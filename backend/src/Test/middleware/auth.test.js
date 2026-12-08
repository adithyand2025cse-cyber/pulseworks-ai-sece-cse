import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import jwt from "jsonwebtoken";
import requireAuth from "../../middlewares/auth.js";
import jwtSecret from "../../config/jwt.js";

describe("Testing Authentication requirement middleware", () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = { headers: {} };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("rejects a request without an authorization header", () => {
    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Login required" });
    expect(next).not.toHaveBeenCalled();
  });

  test("rejects an authorization header that is not Bearer", () => {
    req.headers.authorization = "Basic credentials";

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Login required" });
    expect(next).not.toHaveBeenCalled();
  });

  test("rejects an invalid token", () => {
    req.headers.authorization = "Bearer invalid-token";

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Invalid or expired token" });
    expect(next).not.toHaveBeenCalled();
  });

  test("sets the verified user and continues for a valid token", () => {
    const claims = { userId: "user-123" };
    const token = jwt.sign(claims, jwtSecret);
    req.headers.authorization = `Bearer ${token}`;

    requireAuth(req, res, next);

    expect(req.user).toMatchObject(claims);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
