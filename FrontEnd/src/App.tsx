import { useEffect, useState } from 'react';
import { api } from './services/api';
import type { Pozo, Bomba } from './types';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { LayoutDashboard, Settings, History, Droplets, Trash2, CheckCircle, AlertTriangle, Calendar, RefreshCw, Activity, Waves, Zap, DollarSign } from 'lucide-react';
import './App.css';

type Vista = 'simulador' | 'catalogo' | 'historial';

export default function App() {
  const [vista, setVista] = useState<Vista>('simulador');
  const [pozos, setPozos] = useState<Pozo[]>([]);
  const [bombas, setBombas] = useState<Bomba[]>([]);
  const [simulaciones, setSimulaciones] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);

  const [pozoSel, setPozoSel] = useState('');
  const [bombaSel, setBombaSel] = useState('');
  const [horas, setHoras] = useState('12');
  const [caudal, setCaudal] = useState('80');
  const [resultado, setResultado] = useState<any>(null);
  const [calculando, setCalculando] = useState(false);

  const [nuevoPozo, setNuevoPozo] = useState({ nombre: '', ubicacion: '', nivel_estatico_m: '50', nivel_dinamico_m: '65', diametro_pulgadas: '6' });
  const [nuevaBomba, setNuevaBomba] = useState({ marca: '', modelo: '', potencia_hp: '3', caudal_max_lpm: '80', altura_max_m: '120', eficiencia_nominal: '75' });

  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error'} | null>(null);
  const [modalEliminar, setModalEliminar] = useState<{tipo: 'pozo'|'bomba'|'sim', id: number} | null>(null);

  const mostrarToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const cargarTodo = async () => {
    try {
      const [p, b, s] = await Promise.all([api.getPozos(), api.getBombas(), api.getSimulaciones()]);
      setPozos(p); setBombas(b); setSimulaciones(s);
      if (p.length > 0 && !pozoSel) setPozoSel(p[0].id.toString());
      if (b.length > 0 && !bombaSel) setBombaSel(b[0].id.toString());
    } catch (err: any) {
      mostrarToast(err.message, 'error');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarTodo(); }, []);

  const handleSimular = async (e: React.FormEvent) => {
    e.preventDefault(); setCalculando(true); setResultado(null);
    try {
      const res = await api.simular({ pozo_id: Number(pozoSel), bomba_id: Number(bombaSel), horas_diarias: Number(horas), caudal_extraccion_lpm: Number(caudal) });
      setResultado(res);
      setSimulaciones(await api.getSimulaciones());
      mostrarToast('Simulación calculada con éxito');
    } catch { mostrarToast('Error al calcular la simulación', 'error'); } 
    finally { setCalculando(false); }
  };

  const handleCrearPozo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.crearPozo({ ...nuevoPozo, nivel_estatico_m: Number(nuevoPozo.nivel_estatico_m), nivel_dinamico_m: Number(nuevoPozo.nivel_dinamico_m), diametro_pulgadas: Number(nuevoPozo.diametro_pulgadas) });
      setNuevoPozo({ nombre: '', ubicacion: '', nivel_estatico_m: '50', nivel_dinamico_m: '65', diametro_pulgadas: '6' });
      setPozos(await api.getPozos());
      mostrarToast('Pozo registrado correctamente');
    } catch (err: any) { mostrarToast(err.message, 'error'); }
  };

  const handleCrearBomba = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.crearBomba({ ...nuevaBomba, potencia_hp: Number(nuevaBomba.potencia_hp), caudal_max_lpm: Number(nuevaBomba.caudal_max_lpm), altura_max_m: Number(nuevaBomba.altura_max_m), eficiencia_nominal: Number(nuevaBomba.eficiencia_nominal) });
      setNuevaBomba({ marca: '', modelo: '', potencia_hp: '3', caudal_max_lpm: '80', altura_max_m: '120', eficiencia_nominal: '75' });
      setBombas(await api.getBombas());
      mostrarToast('Bomba registrada correctamente');
    } catch (err: any) { mostrarToast(err.message, 'error'); }
  };

  const confirmarEliminar = async () => {
    if (!modalEliminar) return;
    const { tipo, id } = modalEliminar;
    try {
      if (tipo === 'pozo') { await api.eliminarPozo(id); setPozos(await api.getPozos()); }
      if (tipo === 'bomba') { await api.eliminarBomba(id); setBombas(await api.getBombas()); }
      if (tipo === 'sim') { await api.eliminarSimulacion(id); setSimulaciones(await api.getSimulaciones()); }
      mostrarToast('Registro eliminado exitosamente');
    } catch (err: any) { 
      mostrarToast('No se puede eliminar: tiene historial asociado', 'error'); 
    } finally {
      setModalEliminar(null);
    }
  };

  const formatFecha = (f: string) => new Date(f).toLocaleString('es-BO');

  const ahorroTotal = simulaciones.reduce((acc, sim) => {
    const costoBombeo = Number(sim.costo_mensual_usd);
    const costoCisterna = (Number(sim.caudal_extraccion_lpm) * 60 * Number(sim.horas_diarias) * 30 / 1000) * 15;
    return acc + (costoCisterna - costoBombeo);
  }, 0);

  if (cargando) return <div style={{ padding: 50, color: '#fff' }}>Cargando sistema...</div>;

  return (
    <div className="app-layout">
      <div className="sidebar">
        <div className="logo"><Droplets color="#06b6d4" size={28} /> Simulador de Pozos</div>
        <div className={`nav-item ${vista === 'simulador' ? 'active' : ''}`} onClick={() => setVista('simulador')}>
          <LayoutDashboard size={20} /> Análisis de Costos
        </div>
        <div className={`nav-item ${vista === 'catalogo' ? 'active' : ''}`} onClick={() => setVista('catalogo')}>
          <Settings size={20} /> Gestión y Activos
        </div>
        <div className={`nav-item ${vista === 'historial' ? 'active' : ''}`} onClick={() => setVista('historial')}>
          <History size={20} /> Historial
        </div>
      </div>

      <div className="main-content">
        <div className="topbar">
          <div className="topbar-left">
            <h1>{vista === 'simulador' ? 'Análisis de Costos y Extracción' : vista === 'catalogo' ? 'Gestión y Activos' : 'Historial de Simulaciones'}</h1>
            <p>Comparativa de Bombeo y Energía • Grupo 4</p>
          </div>
          <div className="topbar-right">
            <div className="date-badge"><Calendar size={16} /> Diciembre 2026</div>
            <button className="icon-btn" onClick={cargarTodo} title="Refrescar datos"><RefreshCw size={18} /></button>
          </div>
        </div>

        {vista !== 'catalogo' && (
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-icon"><Waves size={24} /></div>
              <div className="kpi-info"><div className="kpi-label">Total Pozos</div><div className="kpi-value">{pozos.length}</div></div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon green"><Zap size={24} /></div>
              <div className="kpi-info"><div className="kpi-label">Bombas Activas</div><div className="kpi-value">{bombas.length}</div></div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon yellow"><Activity size={24} /></div>
              <div className="kpi-info"><div className="kpi-label">Simulaciones</div><div className="kpi-value">{simulaciones.length}</div></div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon green"><DollarSign size={24} /></div>
              <div className="kpi-info"><div className="kpi-label">Ahorro Proyectado</div><div className="kpi-value">Bs. {ahorroTotal.toFixed(0)}</div></div>
            </div>
          </div>
        )}

        {vista === 'simulador' && (
          <div className="dashboard-grid">
            <div className="card">
              <div className="panel-header"><h2 className="card-title">Configurar Escenario</h2></div>
              <form onSubmit={handleSimular}>
                <div className="form-group"><label>Pozo</label><select value={pozoSel} onChange={(e) => setPozoSel(e.target.value)}>{pozos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
                <div className="form-group"><label>Bomba</label><select value={bombaSel} onChange={(e) => setBombaSel(e.target.value)}>{bombas.map((b) => <option key={b.id} value={b.id}>{b.marca} {b.modelo}</option>)}</select></div>
                <div className="metrics-row">
                  <div className="form-group" style={{flex: 1}}><label>Horas / día</label><input type="number" value={horas} onChange={(e) => setHoras(e.target.value)} /></div>
                  <div className="form-group" style={{flex: 1}}><label>Caudal (LPM)</label><input type="number" value={caudal} onChange={(e) => setCaudal(e.target.value)} /></div>
                </div>
                <button type="submit" className="btn-primary" disabled={calculando}>{calculando ? 'Analizando...' : 'Ejecutar Simulación'}</button>
              </form>
            </div>

            <div className={`card ${resultado ? 'highlight' : ''}`}>
              <div className="panel-header"><h2 className="card-title">Resultados del Escenario</h2></div>
              {resultado ? (
                <>
                  <div className="metrics-row">
                    <div className="metric-box"><div className="metric-label">kWh / día</div><div className="metric-value cyan">{resultado.consumo_kwh_dia}</div></div>
                    <div className="metric-box"><div className="metric-label">Costo Mensual</div><div className="metric-value green">Bs. {resultado.costo_mensual_usd}</div></div>
                    <div className="metric-box"><div className="metric-label">Estado</div><span className={`badge ${resultado.estado_alerta.toLowerCase().replace(/\s/g, '-')}`}>{resultado.estado_alerta}</span></div>
                  </div>
                  
                  <div style={{ height: 200, marginTop: 20 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={[
                        { name: 'Bombeo (x m³)', costo: (Number(resultado.costo_mensual_usd) / Number(resultado.volumen_mensual)) || 0 },
                        { name: 'Cisterna (x m³)', costo: 15.00 }
                      ]} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                        <XAxis dataKey="name" stroke="#9ca3af" tick={{fontSize: 11}} />
                        <YAxis stroke="#9ca3af" tick={{fontSize: 11}} />
                        <Tooltip contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', borderRadius: '8px' }} formatter={(value: any) => [`Bs. ${Number(value).toFixed(2)}`, 'Costo por m³']} />
                        <Bar dataKey="costo" fill="#06b6d4" radius={[4, 4, 0, 0]} barSize={50} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div style={{ marginTop: 15, borderTop: '1px solid #374151', paddingTop: 15 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem' }}>
                      <span style={{ color: '#9ca3af' }}>Altura Dinámica Total (ADT)</span>
                      <strong style={{ color: '#fff' }}>{resultado.adt} m</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem' }}>
                      <span style={{ color: '#9ca3af' }}>Volumen Mensual</span>
                      <strong style={{ color: '#fff' }}>{resultado.volumen_mensual} m³</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem' }}>
                      <span style={{ color: '#9ca3af' }}>Costo Red Cooperativa (Est.)</span>
                      <strong style={{ color: '#f59e0b' }}>Bs. {(Number(resultado.volumen_mensual) * 4.50).toFixed(2)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem' }}>
                      <span style={{ color: '#9ca3af' }}>Costo con Cisterna (Real)</span>
                      <strong style={{ color: '#ef4444' }}>Bs. {resultado.costo_cisterna}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem' }}>
                      <span style={{ color: '#9ca3af' }}>Tarifa Promedio (Escalonada)</span>
                      <strong style={{ color: '#06b6d4' }}>Bs. {resultado.tarifa_promedio} / kWh</strong>
                    </div>
                    <div style={{ marginTop: 10, padding: 10, background: 'rgba(255,255,255,0.05)', borderRadius: 6, fontSize: '0.75rem', color: '#9ca3af' }}>
                      <strong>Desglose Tarifario:</strong><br/>{resultado.detalle_tramos}
                    </div>
                  </div>
                </>
              ) : <p style={{ color: '#9ca3af', marginTop: 40 }}>Ejecuta una simulación para ver los resultados.</p>}
            </div>
          </div>
        )}

        {vista === 'catalogo' && (
          <>
            <div className="dashboard-grid">
              <div className="card">
                <div className="panel-header"><h2 className="card-title">Registrar Nuevo Pozo</h2></div>
                <form onSubmit={handleCrearPozo}>
                  <div className="form-group"><label>Nombre</label><input value={nuevoPozo.nombre} onChange={(e) => setNuevoPozo({ ...nuevoPozo, nombre: e.target.value })} required /></div>
                  <div className="form-group"><label>Ubicación</label><input value={nuevoPozo.ubicacion} onChange={(e) => setNuevoPozo({ ...nuevoPozo, ubicacion: e.target.value })} required /></div>
                  <div className="metrics-row">
                    <div className="form-group" style={{flex: 1}}><label>Nivel Estático (m)</label><input type="number" value={nuevoPozo.nivel_estatico_m} onChange={(e) => setNuevoPozo({ ...nuevoPozo, nivel_estatico_m: e.target.value })} /></div>
                    <div className="form-group" style={{flex: 1}}><label>Nivel Dinámico (m)</label><input type="number" value={nuevoPozo.nivel_dinamico_m} onChange={(e) => setNuevoPozo({ ...nuevoPozo, nivel_dinamico_m: e.target.value })} /></div>
                  </div>
                  <button type="submit" className="btn-primary">Guardar Pozo</button>
                </form>
              </div>
              <div className="card">
                <div className="panel-header"><h2 className="card-title">Registrar Nueva Bomba</h2></div>
                <form onSubmit={handleCrearBomba}>
                  <div className="metrics-row">
                    <div className="form-group" style={{flex: 1}}><label>Marca</label><input value={nuevaBomba.marca} onChange={(e) => setNuevaBomba({ ...nuevaBomba, marca: e.target.value })} required /></div>
                    <div className="form-group" style={{flex: 1}}><label>Modelo</label><input value={nuevaBomba.modelo} onChange={(e) => setNuevaBomba({ ...nuevaBomba, modelo: e.target.value })} required /></div>
                  </div>
                  <div className="metrics-row">
                    <div className="form-group" style={{flex: 1}}><label>Potencia (HP)</label><input type="number" step="0.1" value={nuevaBomba.potencia_hp} onChange={(e) => setNuevaBomba({ ...nuevaBomba, potencia_hp: e.target.value })} /></div>
                    <div className="form-group" style={{flex: 1}}><label>Eficiencia %</label><input type="number" step="0.1" value={nuevaBomba.eficiencia_nominal} onChange={(e) => setNuevaBomba({ ...nuevaBomba, eficiencia_nominal: e.target.value })} /></div>
                  </div>
                  <button type="submit" className="btn-primary">Guardar Bomba</button>
                </form>
              </div>
            </div>
            <div className="dashboard-grid">
              <div className="card" style={{ padding: 0 }}>
                <div className="panel-header" style={{ padding: '20px 20px 0' }}><h2 className="card-title">Lista de Pozos</h2></div>
                <table>
                  <thead><tr><th>ID</th><th>Nombre del Pozo</th><th>Estado</th><th>Acción</th></tr></thead>
                  <tbody>{pozos.map(p => (<tr key={p.id}><td>{p.id}</td><td>{p.nombre}</td><td><span className="status-dot active"></span>Activo</td><td><button className="btn-delete" onClick={() => setModalEliminar({tipo: 'pozo', id: p.id})}><Trash2 size={16}/></button></td></tr>))}</tbody>
                </table>
              </div>
              <div className="card" style={{ padding: 0 }}>
                <div className="panel-header" style={{ padding: '20px 20px 0' }}><h2 className="card-title">Lista de Bombas</h2></div>
                <table>
                  <thead><tr><th>ID</th><th>Marca y Modelo</th><th>Estado</th><th>Acción</th></tr></thead>
                  <tbody>{bombas.map(b => (<tr key={b.id}><td>{b.id}</td><td>{b.marca} {b.modelo}</td><td><span className="status-dot active"></span>Listo</td><td><button className="btn-delete" onClick={() => setModalEliminar({tipo: 'bomba', id: b.id})}><Trash2 size={16}/></button></td></tr>))}</tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {vista === 'historial' && (
          <div className="card" style={{ padding: 0 }}>
             <div className="panel-header" style={{ padding: '20px 20px 0' }}><h2 className="card-title">Actividad Reciente</h2></div>
            <table>
              <thead><tr><th>Fecha</th><th>Pozo</th><th>Bomba</th><th>kWh/día</th><th>Costo (Bs)</th><th>Estado</th><th>Acción</th></tr></thead>
              <tbody>
                {simulaciones.map(s => (
                  <tr key={s.id}>
                    <td>{formatFecha(s.fecha_simulacion)}</td><td>{s.pozo_nombre}</td><td>{s.bomba_marca} {s.bomba_modelo}</td><td>{s.consumo_kwh_dia}</td><td>Bs. {s.costo_mensual_usd}</td>
                    <td><span className={`badge ${s.estado_alerta.toLowerCase().replace(/\s/g, '-')}`}>{s.estado_alerta}</span></td>
                    <td><button className="btn-delete" onClick={() => setModalEliminar({tipo: 'sim', id: s.id})}><Trash2 size={16}/></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>
            {toast.type === 'success' ? <CheckCircle size={20} color="#10b981" /> : <AlertTriangle size={20} color="#ef4444" />}
            {toast.msg}
          </div>
        </div>
      )}

      {modalEliminar && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3 style={{ fontSize: '1.2rem', marginBottom: 10 }}>¿Confirmar eliminación?</h3>
            <p style={{ color: '#9ca3af', marginBottom: 20 }}>Esta acción no se puede deshacer.</p>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setModalEliminar(null)}>Cancelar</button>
              <button className="btn-danger" onClick={confirmarEliminar}>Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
