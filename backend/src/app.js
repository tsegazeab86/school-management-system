const express = require("express");
const cors = require("cors");

const healthRoutes = require("./routes/healthRoutes");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const app = express();

const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

app.disable("x-powered-by");
app.use(
  cors({
    origin: clientUrl,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    service: "school-management-system-api",
    message: "API is running",
  });
});

app.use("/api/health", healthRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
