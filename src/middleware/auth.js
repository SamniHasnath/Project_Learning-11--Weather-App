function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.redirect("/login");
    }
    next();
}

function requireGuest(req, res, next) {
    if (req.session.user) {
        return res.redirect("/dashboard");
    }
    next();
}

function requireRole(role) {
    return (req, res, next) => {
        if (!req.session.user) {
            return res.redirect("/login");
        }
        if (req.session.user.role !== role) {
            return res.status(403).render("error", {
                title: "Forbidden",
                message: "You don't have permission to view this page.",
                user: req.session.user,
            });
        }
        next();
    };
}

module.exports = { requireAuth, requireGuest, requireRole };
