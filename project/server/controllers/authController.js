const User = require("../models/UserModel");
const asyncHandler=require('express-async-handler')
const jwt=require('jsonwebtoken')
const bcrypt =require("bcryptjs");


const publicUser = (user) => {
    const { password, __v, ...profile } = user.toObject();
    return profile;
};

const signUp=asyncHandler(async(req,res)=>{
    const {username,password,role,first_name,last_name} = req.body;
    if (typeof username !== 'string' || username.trim().length < 3 || typeof password !== 'string' || password.length < 8 || password.length > 50) {
        return res.status(400).json({error:'Enter a valid username and password'});
    }
    const user=await User.create({username:username.trim(),password,role,first_name,last_name});
    res.status(201).json({data:publicUser(user)});
});

const logIn=asyncHandler(async(req,res,next)=>{
    //check if user already exists in database
    if (typeof req.body.username !== 'string' || typeof req.body.password !== 'string') {
        return res.status(400).json({error:'Enter username and password'});
    }
    const user=await User.findOne({username:req.body.username.trim()})
    if(!user||!(await bcrypt.compare(req.body.password,user.password))){
        return res.status(401).json({error:"username or passsowrd not correct"});
    }

     //generate Token
    const token=jwt.sign({userId:user._id},process.env.JWT_SECRET_KEY,{
        expiresIn:process.env.JWT_EXPIRE_TIME,
    });

    return res.status(201).json({data:publicUser(user),token});
})

//@desc     make sure user is loged in
const protect=asyncHandler(async(req,res,next)=>{
    //(1)check if token already exists
    let token;
    if(req.headers.authorization&&req.headers.authorization.startsWith('Bearer')){
        token=req.headers.authorization.split(' ')[1];
    }
    if(!token){
        return res.status(401).json({error:'you are not login to get access to this route'})
    }

    //(2)verify token (no change happen | expiration date)
    let decoded;
    try { decoded = jwt.verify(token,process.env.JWT_SECRET_KEY); }
    catch (_) { return res.status(401).json({error:'Session expired or invalid'}); }

    //(3)check if user exists
    const currentUser=await User.findById(decoded.userId).select('role username passwordChangedAt').lean();
    if(!currentUser){
        return res.status(401).json({error:"the user that belongs to this token doesn't exist"})
    }

    //(4)check if user change his password after token created
    if(currentUser.passwordChangedAt){
        const passChangedTimestamp=parseInt(currentUser.passwordChangedAt.getTime()/1000,10);  
    
    //password changed after token created
    if(passChangedTimestamp>decoded.iat){
        return res.status(401).json({error:"the user changed his password , please login again.."})
    }
    }

    req.user = currentUser;
    next();
})

//@desc     make sure user is authorized to access routes
const allowedTo=(...roles)=>asyncHandler(async(req,res,next)=>{
    if(!roles.includes(req.user.role)){
        return res.status(403).json({error:'you are not allowed to access this route'})
    }
    next();
})

module.exports ={
    signUp,
    logIn,
    protect,
    allowedTo
}