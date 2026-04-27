const http = require("http");
const fs = require("fs");
const path = require("path");

const portFromEnvironment = Number.parseInt(process.env.PORT, 10);
const PORT = Number.isInteger(portFromEnvironment) && portFromEnvironment > 0
    ? portFromEnvironment
    : 3000;
const PUBLIC_DIR = __dirname;
const PRIVATE_DIR = path.join(__dirname, "private");
const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const fileTypes = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
};

const blockedPublicFiles = new Set([
    ".env",
    ".env.example",
    ".gitignore",
    "package.json",
    "package-lock.json",
    "railway.json",
    "server.js"
]);

function sendFile(response, filePath) {
    const extension = path.extname(filePath).toLowerCase();
    const contentType = fileTypes[extension] || "application/octet-stream";

    fs.readFile(filePath, (error, content) => {
        if (error) {
            response.writeHead(500, { "Content-Type": "text/plain" });
            response.end("Server error");
            return;
        }

        response.writeHead(200, { "Content-Type": contentType });
        response.end(content);
    });
}

function isSameOrInsideDirectory(parentDirectory, childPath) {
    const relativePath = path.relative(parentDirectory, childPath);
    return !relativePath || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}

function parseBasicAuth(request) {
    const authHeader = request.headers.authorization || "";

    if (!authHeader.startsWith("Basic ")) {
        return null;
    }

    const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
    const separatorIndex = decoded.indexOf(":");

    if (separatorIndex === -1) {
        return null;
    }

    return {
        username: decoded.slice(0, separatorIndex),
        password: decoded.slice(separatorIndex + 1)
    };
}

function requestAdminLogin(response) {
    response.writeHead(401, {
        "Content-Type": "text/plain",
        "WWW-Authenticate": 'Basic realm="SummitWorks Admin", charset="UTF-8"'
    });
    response.end("Admin login required");
}

function handleAdminRequest(request, response) {
    if (!ADMIN_USERNAME || !ADMIN_PASSWORD) {
        response.writeHead(503, { "Content-Type": "text/plain" });
        response.end("Admin credentials are not configured.");
        return;
    }

    const credentials = parseBasicAuth(request);
    const isAuthorized =
        credentials &&
        credentials.username === ADMIN_USERNAME &&
        credentials.password === ADMIN_PASSWORD;

    if (!isAuthorized) {
        requestAdminLogin(response);
        return;
    }

    sendFile(response, path.join(PRIVATE_DIR, "admin.html"));
}

function isBlockedPublicFile(filePath) {
    const fileName = path.basename(filePath);
    return fileName.startsWith(".") || blockedPublicFiles.has(fileName);
}

const server = http.createServer((request, response) => {
    const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    let requestedPath = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;

    if (requestedPath === "/admin" || requestedPath === "/admin/" || requestedPath === "/admin.html") {
        handleAdminRequest(request, response);
        return;
    }

    const filePath = path.join(PUBLIC_DIR, requestedPath);

    // Keep requests inside this project folder.
    if (
        !isSameOrInsideDirectory(PUBLIC_DIR, filePath) ||
        isSameOrInsideDirectory(PRIVATE_DIR, filePath) ||
        isBlockedPublicFile(filePath)
    ) {
        response.writeHead(403, { "Content-Type": "text/plain" });
        response.end("Forbidden");
        return;
    }

    fs.access(filePath, fs.constants.F_OK, (error) => {
        if (error) {
            response.writeHead(404, { "Content-Type": "text/html" });
            response.end("<h1>404 - Page Not Found</h1>");
            return;
        }

        sendFile(response, filePath);
    });
});

server.on("error", (error) => {
    console.error("Server failed to start:");
    console.error(error);
    process.exit(1);
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Admin credentials configured: ${ADMIN_USERNAME && ADMIN_PASSWORD ? "yes" : "no"}`);
});
