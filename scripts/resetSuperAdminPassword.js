
require("dotenv").config({
  path: require("path").join(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const User = require("../models/User");

async function resetPassword() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const user = await User.findOne({
      email: "admin@hrms.com",
    });

    if (!user) {
      console.log("Super Admin account not found.");
      return;
    }

    user.password = "ChangeMe@123";
    await user.save();

    console.log("Super Admin password reset successfully!");
  } catch (error) {
    console.error("Password reset failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

resetPassword();
