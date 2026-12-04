require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");

const createSuperAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const existing = await User.findOne({
      email: "admin@hrms.com"
    });

    if (existing) {
      console.log("Super Admin already exists");
      return;
    }

    const hashedPassword = await bcrypt.hash(
      "ChangeMe@123",
      12
    );

    await User.create({
      name: "HRMS Super Admin",
      email: "admin@hrms.com",
      password: hashedPassword,
      role: "super_admin"
    });

    console.log("Super Admin created successfully");
    console.log("Email: admin@hrms.com");
    console.log("Initial password: ChangeMe@123");
    console.log("Change the password immediately after login.");

  } catch (error) {
    console.error(error.message);
  } finally {
    await mongoose.disconnect();
  }
};

createSuperAdmin();