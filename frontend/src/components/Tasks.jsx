import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import TaskForm from "./TaskForm";
import api from "../api";
import { createSocket } from "../socket";

const API_PATH = "/api/tasks";
const statusFilters = ["All", "To do", "In progress", "Done"];

const Tasks = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") ?? "").trim().toLowerCase();
  const [requestedWorkspaceId] = useState(
    () => searchParams.get("workspace") ?? ""
  );
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(
    () => searchParams.get("workspace") ?? localStorage.getItem("workspaceId") ?? ""
  );
  const [statusFilter, setStatusFilter] = useState("All");
  const [tasks, setTasks] = useState([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workspacesLoading, setWorkspacesLoading] = useState(true);
  const [error, setError] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [workspaceNameInput, setWorkspaceNameInput] = useState("");
  const [workspaceIdInput, setWorkspaceIdInput] = useState(
    () => searchParams.get("workspace") ?? localStorage.getItem("workspaceId") ?? ""
  );
  const [workspaceNotice, setWorkspaceNotice] = useState("");
  const [isWorkspaceBusy, setIsWorkspaceBusy] = useState(false);
  const [socketRevision, setSocketRevision] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get("/api/workspaces")
      .then(({ data }) => {
        if (!active) return;
        setWorkspaces(data);
        const savedId = localStorage.getItem("workspaceId");
        const workspace =
          data.find((item) => item._id === requestedWorkspaceId) ??
          data.find((item) => item._id === savedId) ??
          data[0];
        if (workspace) {
          setSelectedWorkspaceId(workspace._id);
          localStorage.setItem("workspaceId", workspace._id);
        } else {
          setSelectedWorkspaceId("");
          localStorage.removeItem("workspaceId");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ??
              "Unable to load your workspaces."
          );
        }
      })
      .finally(() => {
        if (active) setWorkspacesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestedWorkspaceId]);

  useEffect(() => {
    setWorkspaceIdInput(selectedWorkspaceId);
  }, [selectedWorkspaceId]);

  useEffect(() => {
    if (!selectedWorkspaceId) return undefined;

    let active = true;
    api
      .get(API_PATH, { params: { workspaceId: selectedWorkspaceId } })
      .then(({ data }) => {
        if (active) setTasks(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ??
              "Unable to load workspace tasks. Check that the API server is running."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedWorkspaceId]);

  useEffect(() => {
    if (!selectedWorkspaceId) return undefined;
    const socket = createSocket();
    socket.on("connect", () => {
      setSocketConnected(true);
      socket.emit("workspace:join", { workspaceId: selectedWorkspaceId });
    });
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => {
      setSocketConnected(false);
      setError("Live task updates are unavailable.");
    });
    socket.on("workspace:error", ({ message }) => {
      setError(message ?? "Unable to join live task updates.");
    });
    socket.on("task:created", (task) => {
      if (String(task.workspaceId) !== selectedWorkspaceId) return;
      setTasks((current) =>
        current.some((item) => item._id === task._id)
          ? current
          : [...current, task]
      );
    });
    socket.on("task:updated", (updatedTask) => {
      setTasks((current) =>
        current.map((task) =>
          task._id === updatedTask._id ? updatedTask : task
        )
      );
    });
    socket.on("task:deleted", ({ _id }) => {
      setTasks((current) => current.filter((task) => task._id !== _id));
    });

    return () => {
      socket?.disconnect();
    };
  }, [selectedWorkspaceId, socketRevision]);

  const handleWorkspaceChange = (event) => {
    const workspaceId = event.target.value;
    setSelectedWorkspaceId(workspaceId);
    setEditingTask(null);
    setIsFormOpen(false);
    setLoading(true);
    setTasks([]);
    setError("");
    setWorkspaceNotice("");
    localStorage.setItem("workspaceId", workspaceId);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("workspace", workspaceId);
      return next;
    }, { replace: true });
  };

  const updateWorkspaceQuery = (workspaceId) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (workspaceId) next.set("workspace", workspaceId);
      else next.delete("workspace");
      return next;
    }, { replace: true });
  };

  const handleConnectWorkspace = async (event) => {
    event.preventDefault();
    const workspaceId = workspaceIdInput.trim();
    if (!workspaceId) return;

    setError("");
    setWorkspaceNotice("");
    setIsWorkspaceBusy(true);
    try {
      const { data } = await api.get(`/api/workspaces/${workspaceId}`);
      setWorkspaces((current) => [
        ...current.filter((item) => item._id !== data._id),
        data,
      ]);
      setSelectedWorkspaceId(data._id);
      setTasks([]);
      setLoading(true);
      setSocketConnected(false);
      setSocketRevision((revision) => revision + 1);
      localStorage.setItem("workspaceId", data._id);
      updateWorkspaceQuery(data._id);
      setWorkspaceNotice(`Connected to ${data.name}.`);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ?? "Unable to connect to this workspace."
      );
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const handleCreateWorkspace = async (event) => {
    event.preventDefault();
    const name = workspaceNameInput.trim();
    if (!name) return;

    setError("");
    setWorkspaceNotice("");
    setIsWorkspaceBusy(true);
    try {
      const { data } = await api.post("/api/workspaces", { name });
      const createdWorkspace = { ...data.workspace, role: data.role ?? "admin" };
      setWorkspaces((current) => [
        ...current.filter((item) => item._id !== createdWorkspace._id),
        createdWorkspace,
      ]);
      setWorkspaceNameInput("");
      setWorkspaceIdInput(createdWorkspace._id);
      setSelectedWorkspaceId(createdWorkspace._id);
      setTasks([]);
      setLoading(true);
      setSocketConnected(false);
      localStorage.setItem("workspaceId", createdWorkspace._id);
      updateWorkspaceQuery(createdWorkspace._id);
      setWorkspaceNotice("Workspace created. Live updates are connecting.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ?? "Unable to create workspace."
      );
    } finally {
      setIsWorkspaceBusy(false);
    }
  };

  const closeForm = () => {
    setEditingTask(null);
    setIsFormOpen(false);
  };

  const handleSave = (formData) => {
    setError("");

    const saveRequest = editingTask
      ? api
          .put(
            `${API_PATH}/${editingTask._id}`,
            formData
          )
          .then(({ data }) => {
            const updatedTask = data.task;

            setTasks((currentTasks) =>
              currentTasks.map((task) =>
                task._id === updatedTask._id ? updatedTask : task
              )
            );
          })
      : api.post(API_PATH, {
          ...formData,
          workspaceId: selectedWorkspaceId,
        }).then(({ data }) => {
          setTasks((currentTasks) =>
            currentTasks.some((task) => task._id === data._id)
              ? currentTasks
              : [...currentTasks, data]
          );
        });

    return saveRequest
      .then(() => closeForm())
      .catch((requestError) => {
        setError(
          requestError.response?.data?.message ??
            requestError.response?.data?.error ??
            "Unable to save the task."
        );
      });
  };

  const handleDelete = (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;

    setError("");

    return api
      .delete(`${API_PATH}/${task._id}`)
      .then(() => {
        setTasks((currentTasks) =>
          currentTasks.filter((item) => item._id !== task._id)
        );

        if (editingTask?._id === task._id) {
          closeForm();
        }
      })
      .catch((requestError) => {
        setError(
          requestError.response?.data?.message ??
            requestError.response?.data?.error ??
            "Unable to delete the task."
        );
      });
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesStatus =
      statusFilter === "All" || task.status === statusFilter;
    const matchesSearch = [
      task.title,
      task.description,
      task.owner,
      task.status,
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(searchQuery)
    );

    return matchesStatus && matchesSearch;
  });

  const statusClass = {
    "To do": "bg-[#5d6970]",
    "In progress": "bg-[#2d527c]",
    Done: "bg-[#2f865c]",
  };

  return (
    <main className="mx-auto max-w-6xl px-8 py-8 max-sm:px-4">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold text-[#203b5e]">
            Tasks
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                socketConnected
                  ? "bg-green-100 text-green-800"
                  : "bg-[#edf1f7] text-[#65758b]"
              }`}
              aria-live="polite"
            >
              {socketConnected ? "Online" : "Offline"}
            </span>
          </h1>
          {selectedWorkspaceId && (
            <label className="mt-2 flex items-center gap-2 text-sm text-[#65758b]">
              Workspace
              <select
                value={selectedWorkspaceId}
                onChange={handleWorkspaceChange}
                className="min-h-9 max-w-[240px] rounded-md border border-[#929db0] bg-white px-2 text-sm text-[#263b58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#203b5e]"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace._id} value={workspace._id}>
                    {workspace.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!isFormOpen && (
          <button
            type="button"
            disabled={!selectedWorkspaceId}
            onClick={() => {
              setEditingTask(null);
              setIsFormOpen(true);
            }}
            className="rounded-lg bg-[#203b5e] px-8 py-4 text-sm font-bold text-white transition-colors hover:bg-[#182f4d] disabled:cursor-not-allowed disabled:opacity-50"
          >
            + New Task
          </button>
        )}
      </div>

      <section
        className="mb-6 rounded-xl border border-[#cbd4e1] bg-white p-5 sm:p-6"
        aria-labelledby="workspace-live-heading"
      >
        <h2 id="workspace-live-heading" className="mb-4 text-base font-semibold text-[#203b5e]">
          Workspace live updates
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleCreateWorkspace} className="flex flex-col gap-2">
            <label htmlFor="live-workspace-name" className="text-xs font-medium text-[#65758b]">
              Create workspace
            </label>
            <div className="flex gap-2 max-sm:flex-col">
              <input
                id="live-workspace-name"
                value={workspaceNameInput}
                onChange={(event) => setWorkspaceNameInput(event.target.value)}
                maxLength={80}
                placeholder="Workspace name"
                className="min-h-11 min-w-0 flex-1 rounded-md border border-[#929db0] bg-white px-3 text-sm text-[#242424] placeholder:text-[#8290a5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#203b5e]"
              />
              <button
                type="submit"
                disabled={isWorkspaceBusy || !workspaceNameInput.trim()}
                className="min-h-11 rounded-lg bg-[#203b5e] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#182f4d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isWorkspaceBusy ? "Please wait..." : "Create"}
              </button>
            </div>
          </form>

          <form onSubmit={handleConnectWorkspace} className="flex flex-col gap-2">
            <label htmlFor="live-workspace-id" className="text-xs font-medium text-[#65758b]">
              Workspace ID
            </label>
            <div className="flex gap-2 max-sm:flex-col">
              <input
                id="live-workspace-id"
                value={workspaceIdInput}
                onChange={(event) => setWorkspaceIdInput(event.target.value)}
                placeholder="Paste workspace ID"
                className="min-h-11 min-w-0 flex-1 rounded-md border border-[#929db0] bg-white px-3 text-sm text-[#242424] placeholder:text-[#8290a5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#203b5e]"
              />
              <button
                type="submit"
                disabled={isWorkspaceBusy || !workspaceIdInput.trim()}
                className="min-h-11 rounded-lg border border-[#929db0] bg-white px-5 text-sm font-medium text-[#263b58] transition-colors hover:bg-[#f0f3f8] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isWorkspaceBusy ? "Connecting..." : "Connect"}
              </button>
            </div>
          </form>
        </div>
        <p className="mt-4 text-xs text-[#65758b]" aria-live="polite">
          Socket: {socketConnected ? "Connected" : "Disconnected"}
          {workspaceNotice && <span className="ml-3 text-[#286344]">{workspaceNotice}</span>}
        </p>
      </section>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {isFormOpen && (
        <TaskForm
          key={editingTask?._id ?? "new"}
          task={editingTask}
          workspaceName={workspaces.find((item) => item._id === selectedWorkspaceId)?.name ?? "this workspace"}
          onSubmit={handleSave}
          onCancel={closeForm}
        />
      )}

      {!isFormOpen && (
        <>
          <div className="mb-8 flex flex-wrap gap-3" aria-label="Filter tasks by status">
            {statusFilters.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={`min-w-[122px] rounded-full border border-[#929db0] px-5 py-2 text-sm transition-colors ${
                  statusFilter === status
                    ? "bg-[#dce5f0] text-[#243b59]"
                    : "bg-[#f0f3f8] text-zinc-800 hover:bg-[#e1e8f1]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {selectedWorkspaceId && loading ? (
            <p className="text-sm text-zinc-600">Loading tasks...</p>
          ) : workspacesLoading ? (
            <p className="text-sm text-zinc-600">Loading workspaces...</p>
          ) : !workspaces.length ? (
            <p className="text-sm text-zinc-600">
              Create or join a workspace before adding shared tasks.{" "}
              <Link to="/" className="font-medium text-[#315477] underline">
                Open workspaces
              </Link>
            </p>
          ) : tasks.length > 0 && filteredTasks.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredTasks.map((task) => (
                <article
                  key={task._id}
                  className="flex min-h-[158px] flex-col rounded-[10px] border-2 border-[#929db0] bg-white p-4"
                >
                  <Link
                    to={`/tasks/${task._id}`}
                    aria-label={`View details for ${task.title}`}
                    className="group flex flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#203b5e] focus-visible:ring-offset-2"
                  >
                    <h2 className="mb-3 text-base font-semibold text-zinc-900 group-hover:underline">
                      {task.title}
                    </h2>

                    <div className="mb-3 flex flex-wrap gap-2">
                      <span
                        className={`rounded-xl px-4 py-1.5 text-xs font-semibold text-white ${
                          statusClass[task.status] ?? "bg-[#5d6970]"
                        }`}
                      >
                        {task.status}
                      </span>
                    </div>

                    {task.description && (
                      <p className="mb-3 line-clamp-2 text-sm text-[#65758b]">
                        {task.description}
                      </p>
                    )}

                    <p className="mt-auto text-sm text-[#8290a5]">
                      Owner: {task.owner || "Unassigned"}
                    </p>
                  </Link>

                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setIsFormOpen(true);
                      }}
                      className="rounded-md border border-[#929db0] bg-white px-2.5 py-1 text-xs font-medium text-[#315477] transition-colors hover:bg-[#edf1f7]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(task)}
                      className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            !error && (
              <p className="text-sm text-zinc-600">
                {tasks.length > 0 ? "No tasks match these filters." : "No tasks yet."}
              </p>
            )
          )}
        </>
      )}
    </main>
  );
};

export default Tasks;
