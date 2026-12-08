import winston from "winston";

const logger = winston.createlogger({
    level: 'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    ),
    transports: [
        new winston.transports.Console(),
        new winston.transports.file({ filename:'error.log',level:'error'}),
        new winston.transports.file({ filename:'combined.log'}),

    ]
});

export default logger;