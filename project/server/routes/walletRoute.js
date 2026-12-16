const express = require('express');
const { createWallet, getAllWallets, getWallet, updateWallet, deleteWallet } = require('../controllers/walletController');
const router = express.Router();
const {protect,allowedTo}=require('../controllers/authController');
router.use(protect);
const admin=allowedTo('admin');

router.route('/')
.post(allowedTo('admin','manager'),createWallet)
.get(admin,getAllWallets)

router.route('/:id')
.get(admin,getWallet)
.put(admin,updateWallet)
.delete(admin,deleteWallet)


module.exports = router;