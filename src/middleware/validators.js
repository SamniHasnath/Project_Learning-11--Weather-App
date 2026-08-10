const { body, validationResult } = require("express-validator");

const registerValidators = [
    body("name").trim().notEmpty().withMessage("Name is required").isLength({ max: 100 }),
    body("email").trim().isEmail().withMessage("Enter a valid email address").normalizeEmail(),
    body("password")
        .isLength({ min: 8 })
        .withMessage("Password must be at least 8 characters")
        .matches(/\d/)
        .withMessage("Password must contain at least one number"),
    body("confirmPassword").custom((value, { req }) => {
        if (value !== req.body.password) {
            throw new Error("Passwords do not match");
        }
        return true;
    }),
];

const loginValidators = [
    body("email").trim().isEmail().withMessage("Enter a valid email address").normalizeEmail(),
    body("password").notEmpty().withMessage("Password is required"),
];

const cityValidators = [
    body("city")
        .trim()
        .notEmpty()
        .withMessage("Please enter a city")
        .isLength({ max: 100 })
        .withMessage("City name is too long")
        .matches(/^[a-zA-Z\s\-',.]+$/)
        .withMessage("City name contains invalid characters"),
];

const profileValidators = [
    body("name").trim().notEmpty().withMessage("Name is required").isLength({ max: 100 }),
];

const passwordChangeValidators = [
    body("currentPassword").notEmpty().withMessage("Enter your current password"),
    body("newPassword")
        .isLength({ min: 8 })
        .withMessage("New password must be at least 8 characters")
        .matches(/\d/)
        .withMessage("New password must contain at least one number"),
    body("confirmPassword").custom((value, { req }) => {
        if (value !== req.body.newPassword) {
            throw new Error("New passwords do not match");
        }
        return true;
    }),
];

function firstErrorMessage(req) {
    const result = validationResult(req);
    if (result.isEmpty()) return null;
    return result.array()[0].msg;
}

module.exports = {
    registerValidators,
    loginValidators,
    cityValidators,
    profileValidators,
    passwordChangeValidators,
    firstErrorMessage,
};
