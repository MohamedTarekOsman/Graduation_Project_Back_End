const asyncHandler=require('express-async-handler')
const User = require('../models/UserModel')
const bcrypt = require('bcryptjs');
const withoutPassword = user => { const {password,...profile} = user.toObject(); return profile; };

const createUser=asyncHandler(async(req, res)=>{
        const user=await User.create(req.body)
        res.status(200).json({data: withoutPassword(user)})
    })

const getAllUsers=asyncHandler(async(req, res)=>{
    const user=await User.find({}).select('-password').lean()
    res.status(200).json({data: user})
})

const getUser=asyncHandler(async(req, res)=>{
    const user=await User.findById(req.params.id).select('-password').lean()
    if(!user){
        return res.status(404).json({error:"User not found"})
    }
    res.status(200).json({data: user})
})

const updateUser=asyncHandler(async(req, res)=>{
    const updates = Object.fromEntries(['first_name','last_name','username','role'].filter(k => req.body[k] !== undefined).map(k => [k,req.body[k]]));
    if (req.body.password) {
        updates.password = await bcrypt.hash(req.body.password,8);
        updates.passwordChangedAt = new Date();
    }
    const user=await User.findByIdAndUpdate(req.params.id, {$set:updates},{new:true,runValidators:true}).select('-password').lean();
    if(!user){
        return res.status(404).json({error:"User not found"})
    }
    res.status(200).json({data: user})
})

const deleteUser=asyncHandler(async(req, res)=>{
    if (String(req.user._id) === req.params.id) return res.status(400).json({error:'Cannot delete your current account'});
    const user=await User.findByIdAndDelete(req.params.id)
    if(!user){
        return res.status(404).json({error:"User not found"})
    }
    res.status(200).json({message: "User deleted successfully"})
})

module.exports ={
    createUser,
    getAllUsers,
    getUser,
    updateUser,
    deleteUser
}