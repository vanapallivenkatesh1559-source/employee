
require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./models/User");

const resetPassword = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const user = await User.findOne({
      email: "raja@gmail.com",
    }).select("+password");

    if (!user) {
      console.log("Raja account not found");
      return;
    }

    // Change this to your own new password
    user.password = "RajaNew123!";

    await user.save();

    console.log("Raja password reset successfully!");
  } catch (error) {
    console.error("Password reset error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

resetPassword();
