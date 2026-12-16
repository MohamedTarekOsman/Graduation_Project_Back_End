const express = require('express');
const { signUp, logIn,protect,allowedTo } = require('../controllers/authController');
const router = express.Router();

router.route('/signup')
.post(protect,allowedTo('admin'),signUp)

router.route('/login')
.post(logIn)

module.exports = router;