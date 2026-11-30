const {createHotelServer}=require('./app.cjs');
const app=createHotelServer();
const port=Number(process.env.PORT || 4180);
const host=process.env.HOST || '127.0.0.1';
app.server.listen(port,host,()=>console.log(`Hotel disponible en ${process.env.APP_ORIGIN || `http://${host}:${port}`}`));
process.on('SIGINT',()=>app.close().then(()=>process.exit(0)));
process.on('SIGTERM',()=>app.close().then(()=>process.exit(0)));
