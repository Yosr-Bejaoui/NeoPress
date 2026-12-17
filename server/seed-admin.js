import mongoose from "mongoose";
import dotenv from "dotenv";
import Admin from "./models/Admin.js";

dotenv.config();

const requiredEnvVars = [
  "DEFAULT_ADMIN_NAME",
  "DEFAULT_ADMIN_EMAIL",
  "DEFAULT_ADMIN_PASSWORD"
];
const missingEnvVars = requiredEnvVars.filter((name) => !process.env[name]);
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!mongoUri) {
  missingEnvVars.push("MONGODB_URI or MONGO_URI");
}

if (missingEnvVars.length > 0) {
  console.error(`Missing required environment variables: ${missingEnvVars.join(", ")}`);
  process.exitCode = 1;
} else {
  const fullName = process.env.DEFAULT_ADMIN_NAME.trim();
  const email = process.env.DEFAULT_ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD;
  const force = process.argv.includes("--force");

  const main = async () => {
    await mongoose.connect(mongoUri);
    try {
      const existing = await Admin.findOne({ email });
      if (existing) {
        if (force) {
          existing.fullName = fullName;
          existing.password = password;
          await existing.save();
          console.log("Admin password updated.");
        } else {
          console.log("Admin already exists. Use --force to update its password.");
        }
        return;
      }

      await new Admin({ fullName, email, password }).save();
      console.log("Admin created.");
    } finally {
      await mongoose.disconnect();
    }
  };

  try {
    await main();
  } catch (error) {
    console.error(
      "Failed to seed admin:",
      error instanceof Error ? error.message : "Unknown error"
    );
    process.exitCode = 1;
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}
