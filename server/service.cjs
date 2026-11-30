const crypto = require('node:crypto');
const security = require('./security.cjs');
const ROOMS = [
  { id: 'matrimonial-170', name: 'Matrimonial 170' },
  { id: 'matrimonial-200', name: 'Matrimonial 200' },
  { id: 'cuadruple-280', name: 'Cuádruple 280' }
];
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (message, status = 400) => { throw new HttpError(status, message); };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
function text(value, label, max = 200, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) fail('Revisa el campo ' + label + '.');
  return value.trim();
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Indica fechas válidas.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== value) fail('Indica fechas válidas.');
  return value;
}
function createService(db, key) {
  const now = () => new Date().toISOString();
  const audit = (user, action, id) => db.prepare('INSERT INTO audit(actor_id,action,resource_id,created_at) VALUES(?,?,?,?)').run(user, action, id, now());
  const dniDigest = dni => crypto.createHmac('sha256', key).update('dni:' + dni).digest('hex');
  function publicUser(user) {
    return user ? { id:user.id, username:user.username, email:user.email, dniMasked:'****' + user.dni_last4, role:user.role } : null;
  }
  async function createUser(input, role = 'usuario') {
    const username = text(input.username, 'nombre de usuario', 32, 3);
    if (!/^[\p{L}\p{N}_.-]+$/u.test(username) || username.includes('@')) fail('Usa letras, números, punto, guion o guion bajo en tu usuario.');
    const dni = text(input.dni, 'DNI', 8, 8);
    if (!/^\d{8}$/.test(dni)) fail('El DNI debe contener 8 dígitos.');
    const email = text(input.email, 'correo', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Indica un correo válido.');
    if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 128) fail('La contraseña debe tener entre 10 y 128 caracteres.');
    if (!['admin','usuario'].includes(role)) fail('Rol inválido.');
    const hash = await security.hashPassword(input.password);
    try {
      const result = await db.prepare('INSERT INTO users(username,email,dni_digest,dni_last4,password_hash,role,created_at) VALUES(?,?,?,?,?,?,?) RETURNING id')
        .get(username, email, dniDigest(dni), dni.slice(-4), hash, role, now());
      return publicUser(await db.prepare('SELECT * FROM users WHERE id=?').get(result.id));
    } catch (error) {
      if (error.code==='23505' || String(error.code).includes('CONSTRAINT') || /UNIQUE constraint/.test(error.message)) fail('No se pudo registrar esta cuenta. Revisa tus datos o inicia sesión.', 409);
      throw error;
    }
  }
  // El hash ficticio iguala el coste del login cuando la cuenta no existe.
  const dummyHash = crypto.randomBytes(16).toString('hex') + ':' + crypto.randomBytes(64).toString('hex');
  async function login(input) {
    const identity = text(input.identity, 'usuario o correo', 254);
    if (typeof input.password !== 'string' || input.password.length > 128) fail('Credenciales incorrectas.', 401);
    const user = await db.prepare('SELECT * FROM users WHERE lower(username)=lower(?) OR lower(email)=lower(?)').get(identity, identity);
    const valid = await security.checkPassword(input.password, user?.password_hash || dummyHash);
    if (!user || !valid) fail('Usuario o contraseña incorrectos.', 401);
    return publicUser(user);
  }
  async function activeQuantity(userId) {
    return Number((await db.prepare("SELECT coalesce(sum(quantity),0) AS total FROM reservations WHERE user_id=? AND status IN ('pendiente','confirmada') AND check_out>?").get(userId, today())).total);
  }
  async function createReservation(user, input) {
    const checkIn = date(input.checkIn), checkOut = date(input.checkOut);
    if (checkIn < today() || checkOut <= checkIn) fail('La salida debe ser posterior a la llegada; no puedes reservar fechas pasadas.');
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 3) fail('Selecciona tus habitaciones.');
    const seen = new Set();
    const items = input.items.map(item => {
      if (!item || !ROOMS.some(room => room.id === item.roomType) || seen.has(item.roomType) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 2) fail('Selección de habitaciones inválida.');
      seen.add(item.roomType);
      return { roomType:item.roomType, quantity:item.quantity };
    });
    const quantity = items.reduce((n,item) => n + item.quantity, 0);
    if (quantity > 2) fail('Puedes reservar un máximo de 2 habitaciones.');
    return db.transaction(async()=>{
      if (await activeQuantity(user.id) + quantity > 2) fail('Ya alcanzaste el máximo de 2 habitaciones entre tus reservas activas.', 409);
      const id = 'RES-' + crypto.randomUUID();
      await db.prepare("INSERT INTO reservations(id,user_id,check_in,check_out,items,quantity,status,created_at) VALUES(?,?,?,?,?,?,?,?)").run(id,user.id,checkIn,checkOut,JSON.stringify(items),quantity,'pendiente',now());
      await audit(user.id,'reserva_creada',id);
      return reservation(await db.prepare('SELECT * FROM reservations WHERE id=?').get(id));
    },user.id);
  }
  function reservation(row) {
    const { items, user_id, ...rest } = row;
    return { ...rest, items:JSON.parse(items), userId:user_id };
  }
  async function reservations(user, filters = {}) {
    const all = await db.prepare(`SELECT r.*,u.username,u.email FROM reservations r JOIN users u ON r.user_id=u.id ${user.role==='admin'?'':'WHERE r.user_id=?'} ORDER BY r.created_at DESC`).all(...(user.role==='admin'?[]:[user.id]));
    return all.map(reservation).filter(r => (!filters.status || r.status===filters.status) && (!filters.q || (r.id+' '+r.username+' '+r.email).toLowerCase().includes(filters.q.toLowerCase())));
  }
  async function updateReservation(user, id, status) {
    const row = await db.prepare('SELECT * FROM reservations WHERE id=?').get(id);
    if (!row || (user.role!=='admin' && row.user_id!==user.id)) fail('Reserva no encontrada.', 404);
    const allowed = { pendiente:['confirmada','cancelada'], confirmada:['cancelada','finalizada'] };
    if (user.role!=='admin' && status!=='cancelada') fail('No tienes permiso para esta acción.', 403);
    if (!allowed[row.status]?.includes(status)) fail('Este cambio de estado no está permitido.', 409);
    await db.prepare('UPDATE reservations SET status=? WHERE id=?').run(status,id);
    await audit(user.id,'reserva_'+status,id);
    return reservation(await db.prepare('SELECT * FROM reservations WHERE id=?').get(id));
  }
  async function createComplaint(user, input) {
    const payload = {};
    for (const [field, max] of Object.entries({nombres:150,numeroDocumento:30,domicilio:250,email:254,servicioContratado:250,detalle:5000,pedido:3000})) payload[field] = text(input[field],field,max);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) fail('Indica un correo válido.');
    if (!['DNI','CE','Pasaporte'].includes(input.tipoDocumento)) fail('Selecciona un documento válido.');
    if (input.tipoDocumento==='DNI' && !/^\d{8}$/.test(payload.numeroDocumento)) fail('El DNI debe contener 8 dígitos.');
    payload.tipoDocumento = input.tipoDocumento;
    payload.fecha = date(input.fecha);
    if (payload.fecha > today()) fail('La fecha de reclamo no puede ser futura.');
    for (const [field,max] of Object.entries({telefono:30,nombreApoderado:150,documentoApoderado:30})) payload[field]=input[field]?text(input[field],field,max):'';
    if (payload.documentoApoderado && !payload.nombreApoderado || payload.nombreApoderado && !payload.documentoApoderado) fail('Completa el nombre y documento del apoderado.');
    if (input.montoReclamado!=='' && input.montoReclamado!==undefined && (!Number.isFinite(Number(input.montoReclamado)) || Number(input.montoReclamado)<0 || Number(input.montoReclamado)>1e9)) fail('Monto inválido.');
    payload.montoReclamado = input.montoReclamado === undefined ? '' : String(input.montoReclamado);
    if (!['Reclamo','Queja'].includes(input.tipoReclamo) || input.declaracion!==true) fail('Selecciona el tipo y acepta la declaración.');
    const id = 'REC-' + crypto.randomUUID();
    await db.prepare('INSERT INTO complaints(id,user_id,type,payload,status,created_at) VALUES(?,?,?,?,?,?)').run(id,user.id,input.tipoReclamo,security.encrypt(payload,key),'recibido',now());
    await audit(user.id,'reclamo_creado',id);
    return { id, status:'recibido', type:input.tipoReclamo };
  }
  async function complaints(user) {
    const rows = await db.prepare(`SELECT c.*,u.username FROM complaints c JOIN users u ON c.user_id=u.id ${user.role==='admin'?'':'WHERE c.user_id=?'} ORDER BY c.created_at DESC`).all(...(user.role==='admin'?[]:[user.id]));
    return rows.map(row => {
      const payload = security.decrypt(row.payload,key);
      // Los documentos completos permanecen cifrados; no se devuelven en las listas.
      for (const field of ['numeroDocumento','documentoApoderado']) if (payload[field]) payload[field]='****'+payload[field].slice(-4);
      return { id:row.id, type:row.type, status:row.status, response:row.response, created_at:row.created_at, username:row.username, payload };
    });
  }
  async function updateComplaint(user, id, input) {
    const row = await db.prepare('SELECT * FROM complaints WHERE id=?').get(id);
    if (!row) fail('Reclamo no encontrado.',404);
    const allowed = {recibido:['en_revision','atendido'],en_revision:['atendido']};
    if (!allowed[row.status]?.includes(input.status)) fail('Este cambio de estado no está permitido.',409);
    const response = text(input.response || '', 'respuesta',3000,input.status==='atendido'?1:0);
    await db.prepare('UPDATE complaints SET status=?,response=? WHERE id=?').run(input.status,response,id);
    await audit(user.id,'reclamo_'+input.status,id);
    return { id, status:input.status };
  }
  return { createUser,login,publicUser,createReservation,reservations,updateReservation,activeQuantity,createComplaint,complaints,updateComplaint };
}
module.exports = { createService, HttpError, fail, ROOMS, today };
