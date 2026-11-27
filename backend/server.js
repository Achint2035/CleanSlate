
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();

const PORT = process.env.PORT || 5000;
const PYTHON_ENGINE_URL =
  process.env.PYTHON_ENGINE_URL || "http://127.0.0.1:8000";

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

if (!JWT_SECRET) {
  console.error("Missing JWT_SECRET in backend/.env");
  process.exit(1);
}

app.use(cors({
  origin: [FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
  methods: ["GET", "POST", "DELETE", "PUT"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "2mb" }));

// -------------------------------------
// DATABASE MODELS
// -------------------------------------

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 150
  },
  password: {
    type: String,
    required: true,
    select: false
  }
}, { timestamps: true });

const User = mongoose.model("User", userSchema);

const historySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  filename: {
    type: String,
    required: true
  },
  totalRows: Number,
  totalColumns: Number,
  qualityScore: Number,
  missingValues: mongoose.Schema.Types.Mixed,
  duplicateRows: Number,
  invalidEmails: Number,
  cleaningSummary: mongoose.Schema.Types.Mixed,
  operation: {
    type: String,
    enum: ["analysis", "comparison"],
    default: "analysis"
  }
}, { timestamps: true });

const History = mongoose.model("History", historySchema);

// -------------------------------------
// DATABASE CONNECTION
// -------------------------------------

async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from backend/.env");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB connected successfully.");
}

// -------------------------------------
// AUTHENTICATION
// -------------------------------------

function createToken(user) {
  return jwt.sign(
    { userId: user._id.toString() },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function authMiddleware(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Please log in to continue."
    });
  }

  const token = authorization.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Your session is invalid or expired. Please log in again."
    });
  }
}

// -------------------------------------
// FILE UPLOAD CONFIGURATION
// -------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    const allowed = /\.(csv|xlsx|xls)$/i;

    if (!allowed.test(file.originalname)) {
      return callback(
        new Error("Only CSV, XLSX and XLS files are supported.")
      );
    }

    callback(null, true);
  }
});

function createPythonForm(file) {
  const form = new FormData();

  form.append("file", file.buffer, {
    filename: file.originalname,
    contentType: file.mimetype || "application/octet-stream"
  });

  return form;
}

function handleError(error, res, fallbackMessage) {
  const status = error.response?.status || 500;
  const detail = error.response?.data?.detail;

  let message = fallbackMessage;

  if (typeof detail === "string") {
    message = detail;
  } else if (error.code === "ECONNREFUSED") {
    message = "Python engine is unavailable. Please check that it is running.";
  } else if (error.message) {
    message = error.message;
  }

  return res.status(status).json({
    success: false,
    message
  });
}

// -------------------------------------
// DATA QUALITY SCORE
// -------------------------------------

function calculateQualityScore(analysis) {
  if (!analysis) return 0;

  const rows = Number(analysis.total_rows || 0);
  const columns = Number(analysis.total_columns || 0);
  const totalCells = rows * columns;

  if (!totalCells) return 0;

  const missing = Object.values(analysis.missing_values || {})
    .reduce((sum, count) => sum + Number(count || 0), 0);

  const issues =
    missing +
    Number(analysis.duplicate_rows || 0) * columns +
    Number(analysis.invalid_emails || 0);

  return Math.max(
    0,
    Math.min(100, Math.round((1 - issues / totalCells) * 100))
  );
}

// -------------------------------------
// SAVE ANALYSIS HISTORY
// -------------------------------------

async function saveHistory(userId, filename, analysis, operation, summary) {
  return History.create({
    user: userId,
    filename,
    totalRows: analysis.total_rows,
    totalColumns: analysis.total_columns,
    qualityScore: calculateQualityScore(analysis),
    missingValues: analysis.missing_values,
    duplicateRows: analysis.duplicate_rows,
    invalidEmails: analysis.invalid_emails,
    operation,
    cleaningSummary: summary || {}
  });
}

// -------------------------------------
// BASIC ROUTES
// -------------------------------------

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to CleanSlate Backend!",
    status: "Running",
    version: "2.0.0"
  });
});

app.get("/api/health", async (req, res) => {
  try {
    const pythonResponse = await axios.get(
      `${PYTHON_ENGINE_URL}/health`,
      { timeout: 5000 }
    );

    res.json({
      success: true,
      backend: "healthy",
      database: mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
      pythonEngine: pythonResponse.data
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      backend: "running",
      database: mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
      pythonEngine: "unavailable"
    });
  }
});

// -------------------------------------
// SIGNUP
// -------------------------------------

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required."
      });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Name must contain between 2 and 80 characters."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword
    });

    const token = createToken(user);

    res.status(201).json({
      success: true,
      message: "Account created successfully.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    res.status(500).json({
      success: false,
      message: "Account registration failed."
    });
  }
});

// -------------------------------------
// LOGIN
// -------------------------------------

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required."
      });
    }

    const user = await User.findOne({
      email: String(email).trim().toLowerCase()
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    res.json({
      success: true,
      message: "Login successful.",
      token: createToken(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Login failed."
    });
  }
});

// -------------------------------------
// CURRENT USER PROFILE
// -------------------------------------

app.get("/api/auth/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Could not retrieve user profile."
    });
  }
});

// -------------------------------------
// UPDATE PROFILE
// -------------------------------------

app.put("/api/auth/profile", authMiddleware, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Name must contain between 2 and 80 characters."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { name },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Profile update failed."
    });
  }
});

// -------------------------------------
// ANALYZE DATASET
// -------------------------------------

app.post(
  "/api/analyze",
  authMiddleware,
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a dataset."
      });
    }

    try {
      const form = createPythonForm(req.file);

      const response = await axios.post(
        `${PYTHON_ENGINE_URL}/analyze`,
        form,
        {
          headers: form.getHeaders(),
          maxBodyLength: Infinity,
          timeout: 120000
        }
      );

      const analysis = response.data.analysis;

      await saveHistory(
        req.userId,
        req.file.originalname,
        analysis,
        "analysis"
      );

      res.json({
        success: true,
        ...response.data
      });
    } catch (error) {
      handleError(error, res, "Dataset analysis failed.");
    }
  }
);

// -------------------------------------
// COMPARE DATASET
// -------------------------------------

app.post(
  "/api/compare",
  authMiddleware,
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a dataset."
      });
    }

    try {
      const form = createPythonForm(req.file);

      const response = await axios.post(
        `${PYTHON_ENGINE_URL}/compare`,
        form,
        {
          headers: form.getHeaders(),
          maxBodyLength: Infinity,
          timeout: 120000
        }
      );

      await saveHistory(
        req.userId,
        req.file.originalname,
        response.data.after,
        "comparison",
        response.data.cleaning_summary
      );

      res.json({
        success: true,
        ...response.data
      });
    } catch (error) {
      handleError(error, res, "Dataset comparison failed.");
    }
  }
);

// -------------------------------------
// CLEAN AND DOWNLOAD DATASET
// -------------------------------------

app.post(
  "/api/clean",
  authMiddleware,
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a dataset."
      });
    }

    try {
      const form = createPythonForm(req.file);

      const response = await axios.post(
        `${PYTHON_ENGINE_URL}/clean`,
        form,
        {
          headers: form.getHeaders(),
          responseType: "arraybuffer",
          maxBodyLength: Infinity,
          timeout: 120000
        }
      );

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="cleanslate_cleaned.csv"'
      );

      res.setHeader(
        "X-Original-Rows",
        response.headers["x-original-rows"] || "0"
      );

      res.setHeader(
        "X-Cleaned-Rows",
        response.headers["x-cleaned-rows"] || "0"
      );

      res.send(Buffer.from(response.data));
    } catch (error) {
      handleError(error, res, "Dataset cleaning failed.");
    }
  }
);

// -------------------------------------
// USER ANALYSIS HISTORY
// -------------------------------------

app.get("/api/history", authMiddleware, async (req, res) => {
  try {
    const history = await History.find({
      user: req.userId
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Could not load analysis history."
    });
  }
});

// -------------------------------------
// DELETE ONE HISTORY RECORD
// -------------------------------------

app.delete(
  "/api/history/:id",
  authMiddleware,
  async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid history record ID."
        });
      }

      const deleted = await History.findOneAndDelete({
        _id: req.params.id,
        user: req.userId
      });

      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: "History record not found."
        });
      }

      res.json({
        success: true,
        message: "History record deleted."
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Could not delete history record."
      });
    }
  }
);

// -------------------------------------
// DELETE ALL USER HISTORY
// -------------------------------------

app.delete("/api/history", authMiddleware, async (req, res) => {
  try {
    await History.deleteMany({ user: req.userId });

    res.json({
      success: true,
      message: "Your analysis history has been cleared."
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Could not clear history."
    });
  }
});

// -------------------------------------
// ERROR HANDLING
// -------------------------------------

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: "File size exceeds the 25 MB limit."
      });
    }
  }

  return res.status(400).json({
    success: false,
    message: error.message || "An unexpected error occurred."
  });
});

// -------------------------------------
// START SERVER
// -------------------------------------

async function startServer() {
  try {
    await connectDatabase();

    app.listen(PORT, () => {
      console.log("----------------------------------");
      console.log("CleanSlate Backend v2.0");
      console.log(`Backend: http://localhost:${PORT}`);
      console.log(`Python: ${PYTHON_ENGINE_URL}`);
      console.log("MongoDB: Connected");
      console.log("----------------------------------");
    });
  } catch (error) {
    console.error("Backend startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
