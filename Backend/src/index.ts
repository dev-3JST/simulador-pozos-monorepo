import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { testConnection, pool } from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

testConnection();

const guardarEnTxt = (mensaje: string) => {
  const rutaTxt = path.join(process.cwd(), 'registro_auditoria.txt');
  const fecha = new Date().toLocaleString('es-BO');
  fs.appendFileSync(rutaTxt, `[${fecha}] ${mensaje}\n`);
};

app.get('/api/wells', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pozos');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener los pozos' });
  }
});

app.get('/api/equipment', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM bombas');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener los equipos' });
  }
});

app.post('/api/wells', async (req, res) => {
  try {
    const { nombre, ubicacion, nivel_estatico_m, nivel_dinamico_m, diametro_pulgadas } = req.body;
    if (!nombre || !ubicacion) return res.status(400).json({ error: 'Nombre y ubicación son obligatorios' });
    const [result]: any = await pool.query(
      `INSERT INTO pozos (nombre, ubicacion, nivel_estatico_m, nivel_dinamico_m, diametro_pulgadas) VALUES (?, ?, ?, ?, ?)`,
      [nombre, ubicacion, nivel_estatico_m, nivel_dinamico_m, diametro_pulgadas]
    );
    guardarEnTxt(`NUEVO POZO: ${nombre} en ${ubicacion}`);
    res.status(201).json({ id: result.insertId, nombre, ubicacion });
  } catch (error) {
    res.status(500).json({ error: 'Error al crear el pozo' });
  }
});

app.delete('/api/wells/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM pozos WHERE id = ?', [req.params.id]);
    guardarEnTxt(`POZO ELIMINADO: ID ${req.params.id}`);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar el pozo' });
  }
});

app.post('/api/equipment', async (req, res) => {
  try {
    const { marca, modelo, potencia_hp, caudal_max_lpm, altura_max_m, eficiencia_nominal } = req.body;
    if (!marca || !modelo) return res.status(400).json({ error: 'Marca y modelo son obligatorios' });
    const [result]: any = await pool.query(
      `INSERT INTO bombas (marca, modelo, potencia_hp, caudal_max_lpm, altura_max_m, eficiencia_nominal) VALUES (?, ?, ?, ?, ?, ?)`,
      [marca, modelo, potencia_hp, caudal_max_lpm, altura_max_m, eficiencia_nominal]
    );
    guardarEnTxt(`NUEVA BOMBA: ${marca} ${modelo} (${potencia_hp} HP)`);
    res.status(201).json({ id: result.insertId, marca, modelo });
  } catch (error) {
    res.status(500).json({ error: 'Error al crear la bomba' });
  }
});

app.delete('/api/equipment/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM bombas WHERE id = ?', [req.params.id]);
    guardarEnTxt(`BOMBA ELIMINADA: ID ${req.params.id}`);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la bomba' });
  }
});

app.post('/api/simulate', async (req, res) => {
  try {
    const { pozo_id, bomba_id, horas_diarias, caudal_extraccion_lpm } = req.body;

    // 1. Obtener Bomba
    const [bombas]: any = await pool.query('SELECT * FROM bombas WHERE id = ?', [bomba_id]);
    if (bombas.length === 0) return res.status(404).json({ error: 'Bomba no encontrada' });
    const bomba = bombas[0];

    // 2. Obtener Pozo (Para la ADT)
    const [pozos]: any = await pool.query('SELECT * FROM pozos WHERE id = ?', [pozo_id]);
    if (pozos.length === 0) return res.status(404).json({ error: 'Pozo no encontrado' });
    const pozo = pozos[0];

    // 3. Cálculo ADT Real (Abatimiento + 10m de pérdidas por fricción)
    const nivel_estatico = Number(pozo.nivel_estatico_m);
    const nivel_dinamico = Number(pozo.nivel_dinamico_m);
    const abatimiento = nivel_dinamico - nivel_estatico;
    const adt_calculada = abatimiento + 10;

    // 4. Cálculo Energético Real (con eficiencia)
    const potencia_kw = Number(bomba.potencia_hp) * 0.746;
    const eficiencia_decimal = Number(bomba.eficiencia_nominal) / 100;
    const consumo_kwh_dia = (potencia_kw * Number(horas_diarias)) / eficiencia_decimal;
    const consumo_mensual = consumo_kwh_dia * 30;

    // 5. Cálculo Tarifario Escalonado
    const [tarifas]: any = await pool.query('SELECT * FROM tarifas ORDER BY consumo_min_kwh ASC');
    let costo_mensual = 0;
    let restante = consumo_mensual;

    for (const tramo of tarifas) {
      if (restante <= 0) break;
      const capacidad_tramo = tramo.consumo_max_kwh - tramo.consumo_min_kwh;
      const kwh_en_tramo = Math.min(restante, capacidad_tramo);
      costo_mensual += kwh_en_tramo * Number(tramo.precio_kwh_usd);
      restante -= kwh_en_tramo;
    }

    // 6. Cálculo Real de Cisterna
    const volumen_mensual_m3 = (Number(caudal_extraccion_lpm) * 60 * Number(horas_diarias) * 30) / 1000;
    const precio_m3_cisterna = 15.00;
    const costo_cisterna_real = volumen_mensual_m3 * precio_m3_cisterna;

    // 7. Alerta Unificada
    let estado_alerta = 'Óptimo';
    if (consumo_kwh_dia > 30) estado_alerta = 'Advertencia';
    if (consumo_kwh_dia > 40) estado_alerta = 'Informativo';

    const [result]: any = await pool.query(
      `INSERT INTO simulaciones (pozo_id, bomba_id, horas_diarias, caudal_extraccion_lpm, consumo_kwh_dia, costo_mensual_usd, eficiencia_hidraulica, estado_alerta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [pozo_id, bomba_id, horas_diarias, caudal_extraccion_lpm, consumo_kwh_dia, costo_mensual, bomba.eficiencia_nominal, estado_alerta]
    );

    guardarEnTxt(`SIMULACIÓN: Pozo ${pozo.nombre}, Bomba ${bomba.marca}, ADT ${adt_calculada}m, Consumo ${consumo_kwh_dia.toFixed(2)} kWh, Alerta: ${estado_alerta}`);

    res.json({
      id: result.insertId,
      consumo_kwh_dia: consumo_kwh_dia.toFixed(2),
      costo_mensual_usd: costo_mensual.toFixed(2),
      estado_alerta,
      eficiencia_hidraulica: bomba.eficiencia_nominal,
      adt: adt_calculada.toFixed(2), // ADT REAL CALCULADA
      caudal_real: caudal_extraccion_lpm,
      volumen_mensual: volumen_mensual_m3.toFixed(2),
      costo_cisterna: costo_cisterna_real.toFixed(2),
      consumo_mensual: consumo_mensual.toFixed(2),
      tarifa_promedio: ((costo_mensual / consumo_mensual) || 0).toFixed(2),
      detalle_tramos: `Tramo 1: Bs. ${(Math.min(consumo_mensual, 100) * 0.90).toFixed(2)} | Tramo 2: Bs. ${(Math.max(0, Math.min(consumo_mensual - 100, 200)) * 1.10).toFixed(2)} | Tramo 3: Bs. ${(Math.max(0, consumo_mensual - 300) * 1.30).toFixed(2)}`
    });
  } catch (error) {
    console.error('Error en simulación:', error);
    res.status(500).json({ error: 'Error al procesar la simulación' });
  }
});

app.get('/api/simulations', async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.id, s.horas_diarias, s.caudal_extraccion_lpm, s.consumo_kwh_dia,
        s.costo_mensual_usd, s.eficiencia_hidraulica, s.estado_alerta, s.fecha_simulacion,
        COALESCE(p.nombre, 'Pozo Eliminado') AS pozo_nombre, 
        COALESCE(b.marca, 'Equipo') AS bomba_marca, 
        COALESCE(b.modelo, 'Eliminado') AS bomba_modelo
      FROM simulaciones s
      LEFT JOIN pozos p ON s.pozo_id = p.id
      LEFT JOIN bombas b ON s.bomba_id = b.id
      ORDER BY s.fecha_simulacion DESC
    `);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener simulaciones' });
  }
});

app.delete('/api/simulations/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM simulaciones WHERE id = ?', [req.params.id]);
    guardarEnTxt(`SIMULACIÓN ELIMINADA: ID ${req.params.id}`);
    res.json({ success: true, message: 'Simulación eliminada' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la simulación' });
  }
});

app.get('/', (_req, res) => {
  res.send('Backend de Pozos funcionando. Prueba /api/wells');
});

app.listen(PORT, () => {
  console.log(`🚀 Backend corriendo en http://localhost:${PORT}`);
});
