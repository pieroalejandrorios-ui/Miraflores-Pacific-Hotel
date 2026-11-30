const {createHotelServer}=require('./app.cjs');
let application;
module.exports=async(req,res)=>{
  try{
    application ||= createHotelServer({production:true});
    return await application.handler(req,res);
  }catch(error){
    console.error('No se pudo iniciar el servidor:',error.code||error.name);
    if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({error:'El servidor necesita completar su configuración. Contacta con el hotel.'}));
  }
};
