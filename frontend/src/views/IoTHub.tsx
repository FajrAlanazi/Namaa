/** Namaa — Hardware & IoT Integration Hub (بوابة الربط مع الهاردوير والحساسات). */
import { useRef, useState } from 'react';
import { useNamaa } from '../store';
import { Panel, Btn, Pill, Table, useL } from '../components/ui';
import { parsePacket } from '../security/validation';
import { can } from '../security/auth';
import { S } from '../engine/physics';

export const SAMPLE_PACKET = {
  dev: 'NAMAA-GW-01', fw: '1.0.0', ts: '2026-12-14 06:00', flocculant: 'F1', dose: 550, flow: 50.2, feed_turb: 430,
  water: { ph: 7.48, ec: 0.92, tds: 590, turb: 2.6, na: 35.4, ca: 41.8, mg: 15.9, k: 8 },
  climate: { t: 18.4, tmax: 24.1, tmin: 11.3, rh: 38, u2: 2.4, rs: 15.2, rain: 0, doy: 348 },
  soil: { p1: 15.8, p2: 16.4, p3: 17.1 }, ndvi: { p1: 0.66, p2: 0.62, p3: 0.55 }, level: { tk101: 1.2, tk301: 2.1, tk302: 1.4 },
};

const PINOUT = [
  { sig: 'RS485 (MAX3485) — pH, EC/TDS, turbidity, Na⁺/Ca²⁺ ISE transmitters', pin: 'UART1 TX=GPIO17 · RX=GPIO18 · DE/RE=GPIO16', bus: 'Modbus-RTU (per-sensor baud, e.g. 4800/9600 8N1)' },
  { sig: 'BME280 (T, RH, P) + AS7265x 18-ch spectral (NDVI 680/860 nm)', pin: 'I²C SDA=GPIO8 · SCL=GPIO9', bus: 'I²C 0x76 / 0x49' },
  { sig: 'Capacitive soil probes P1 / P2 / P3', pin: 'GPIO4 / GPIO5 / GPIO6', bus: 'ADC1 12-bit' },
  { sig: 'Pyranometer 0–2 V (Rs)', pin: 'GPIO7', bus: 'ADC1' },
  { sig: 'Cup anemometer (u₂)', pin: 'GPIO15', bus: 'PCNT pulse counter' },
  { sig: 'JSN-SR04T level TK-101 / TK-301 / TK-302', pin: 'TRIG=GPIO10 (shared) · ECHO=GPIO11 / 12 / 13', bus: 'GPIO, sequential firing' },
  { sig: 'Valves V-201, V-202, V-203, V-204, IV-1, IV-2, IV-3 (24 V)', pin: 'GPIO39, 40, 41, 42, 47, 48, 1', bus: 'opto-isolated relay board' },
  { sig: 'Peristaltic F1/F2 dosing pump DP-101', pin: 'GPIO2', bus: 'LEDC PWM 1 kHz → driver' },
  { sig: 'LoRaWAN AT module (optional, e.g. RAK3172)', pin: 'UART2 TX=GPIO14 · RX=GPIO21', bus: 'UART 115200' },
  { sig: 'Reserved — do not use', pin: 'GPIO0/3/45/46 strapping · 19/20 USB · 26–32 flash · 33–37 octal PSRAM (R8) · 43/44 console', bus: '—' },
];
const MODBUS = [
  { dev: 'pH (addr 0x01)', reg: '0x0000', val: 'pH × 100', fc: '03' },
  { dev: 'EC/TDS (addr 0x02)', reg: '0x0000 / 0x0002', val: 'µS/cm, mg/L', fc: '03' },
  { dev: 'Turbidity (addr 0x03)', reg: '0x0000', val: 'NTU × 10', fc: '03' },
  { dev: 'Na⁺ ISE transmitter (0x04)', reg: '0x0000', val: 'mg/L × 10', fc: '03' },
  { dev: 'Ca²⁺ ISE transmitter (0x05)', reg: '0x0000', val: 'mg/L × 10', fc: '03' },
  { dev: 'Mg²⁺ (via hardness − Ca) (0x06)', reg: '0x0000', val: 'mg/L × 10', fc: '03' },
];

interface SerialPortLike { open: (o: { baudRate: number }) => Promise<void>; readable: ReadableStream<Uint8Array>; close: () => Promise<void> }

export default function IoTHub() {
  const L = useL();
  const st = useNamaa();
  const { source, hwLog, session } = st;
  const [pkt, setPkt] = useState(JSON.stringify(SAMPLE_PACKET, null, 1));
  const [broker, setBroker] = useState('ws://192.168.1.50:9001');
  const [topic, setTopic] = useState('namaa/+/telemetry');
  const [status, setStatus] = useState('');
  const [adc, setAdc] = useState(820);
  const [ph7, setPh7] = useState(0), [ph4, setPh4] = useState(171);
  const mqttRef = useRef<{ end: () => void } | null>(null);
  const portRef = useRef<SerialPortLike | null>(null);
  const mayHw = can(session, 'hardware');
  const log = (dir: 'in' | 'out' | 'err', text: string) => useNamaa.setState((s) => ({ hwLog: [{ ts: new Date().toISOString().slice(11, 19), dir, text: text.slice(0, 400) }, ...s.hwLog].slice(0, 80) }));

  const handle = (text: string) => {
    try { const p = parsePacket(text); st.ingestPacket(p); log('in', text); }
    catch (e) { log('err', `${(e as Error).message}: ${text.slice(0, 80)}`); }
  };
  const goHw = () => { st.set({ source: 'HW', playing: false }); st.audit('MODE_HARDWARE', 'Live ESP32/MQTT/WebSerial mode'); };
  const goTwin = () => { mqttRef.current?.end(); void portRef.current?.close().catch(() => undefined); st.loadRows('DB', 'ALL'); st.audit('MODE_TWIN', 'Digital twin simulation mode'); };

  const connectSerial = async () => {
    const nav = navigator as Navigator & { serial?: { requestPort: () => Promise<SerialPortLike> } };
    if (!nav.serial) { setStatus(L('WebSerial غير مدعوم في هذا المتصفح (يعمل على Chrome/Edge للحاسب؛ غير متاح على iPhone/iPad).', 'WebSerial not supported here (Chrome/Edge desktop; not available on iPhone/iPad).')); return; }
    try {
      const port = await nav.serial.requestPort(); await port.open({ baudRate: 115200 }); portRef.current = port; goHw();
      setStatus('WebSerial 115200 8N1 — connected');
      const reader = port.readable.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
      let buf = '';
      for (;;) { const { value, done } = await reader.read(); if (done) break; buf += value; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) handle(line); } if (buf.length > 16384) buf = ''; }
    } catch (e) { setStatus((e as Error).message); }
  };
  const connectMqtt = async () => {
    if (!/^wss?:\/\/[\w.\-:[\]]+(\/[\w\-/]*)?$/.test(broker)) { setStatus(L('عنوان الوسيط غير صالح', 'Invalid broker URL')); return; }
    try {
      const mqtt = await import('mqtt');
      const c = mqtt.connect(broker, { connectTimeout: 6000, reconnectPeriod: 0, clientId: `namaa-hmi-${Math.random().toString(16).slice(2, 8)}` });
      mqttRef.current = c;
      c.on('connect', () => { setStatus(`MQTT connected · ${topic}`); c.subscribe(topic); goHw(); });
      c.on('message', (_t: string, m: Uint8Array) => handle(new TextDecoder().decode(m)));
      c.on('error', (e: Error) => setStatus(`MQTT: ${e.message}`));
    } catch (e) { setStatus((e as Error).message); }
  };
  const vwc = S.soil_probe_calibration.slope * adc + S.soil_probe_calibration.intercept;
  const phSlope = (ph4 - ph7) / (7 - 4);

  return (
    <div className="space-y-3">
      <Panel title={L('وضع التشغيل', 'Operating mode')} right={<Pill>{source === 'HW' ? L('هاردوير حي', 'LIVE HARDWARE') : L('توأم رقمي', 'DIGITAL TWIN')}</Pill>}>
        <div className="flex flex-wrap gap-2">
          <Btn active={source !== 'HW'} onClick={goTwin}>{L('محاكاة التوأم الرقمي (namaa.db)', 'Digital-twin simulation (namaa.db)')}</Btn>
          <Btn active={source === 'HW'} disabled={!mayHw} onClick={goHw}>{L('وضع ESP32 الحي', 'Live ESP32 mode')}</Btn>
        </div>
        {status && <p className="mt-2 text-xs text-ink2">{status}</p>}
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={L('الاتصال بالبوابة', 'Gateway connection')}>
          <div className="space-y-3">
            <div><Btn disabled={!mayHw} onClick={connectSerial}>WebSerial (USB-C ESP32-S3)</Btn>
              <p className="mt-1 text-[11px] text-ink3">{L('سطر JSON لكل قراءة، 115200 baud، ينتهي بـ \\n', 'One JSON line per reading, 115200 baud, \\n-terminated')}</p></div>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input dir="ltr" className="border border-line bg-panel2 px-2 py-1.5 font-mono text-[11px] text-ink" value={broker} onChange={(e) => setBroker(e.target.value.trim())} aria-label="broker" />
              <input dir="ltr" className="border border-line bg-panel2 px-2 py-1.5 font-mono text-[11px] text-ink" value={topic} onChange={(e) => setTopic(e.target.value.trim().slice(0, 80))} aria-label="topic" />
              <Btn disabled={!mayHw} onClick={connectMqtt}>MQTT/WS</Btn>
            </div>
            <p className="text-[11px] text-ink3">{L('MQTT عبر WebSocket إلى وسيط محلي (مثل Mosquitto بمنفذ 9001) — يعمل داخل شبكة المصنع دون إنترنت. ملاحظة: الصفحة المنشورة عبر HTTPS تتطلب wss://.', 'MQTT over WebSocket to a local broker (e.g. Mosquitto on 9001) — works on the plant LAN without internet. Note: the HTTPS-hosted page requires wss://.')}</p>
          </div>
        </Panel>
        <Panel title={L('حاقن الحزم (اختبار حمولة JSON)', 'Packet injector (JSON payload test)')}>
          <textarea dir="ltr" className="h-44 w-full border border-line bg-panel2 p-2 font-mono text-[10.5px] text-ink" value={pkt} onChange={(e) => setPkt(e.target.value)} spellCheck={false} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn kind="primary" disabled={!mayHw} onClick={() => { if (source !== 'HW') goHw(); handle(pkt); }}>{L('إرسال الحزمة', 'Send packet')}</Btn>
            <Btn onClick={() => setPkt(JSON.stringify({ ...SAMPLE_PACKET, water: { ...SAMPLE_PACKET.water, ph: 19, ec: 0.9 } }, null, 1))}>{L('حزمة مزيّفة (اختبار الحماية)', 'Spoofed packet (defence test)')}</Btn>
          </div>
        </Panel>
      </div>
      <Panel title={L('سجل الحزم الحية', 'Live packet log')}>
        <div dir="ltr" className="max-h-52 overflow-auto border border-line bg-panel2 p-2 font-mono text-[10.5px]">
          {hwLog.length === 0 ? <span className="text-ink3">—</span> : hwLog.map((h, i) => <div key={i} className={h.dir === 'err' ? 'text-crit' : 'text-ink2'}>{h.ts} {h.dir === 'in' ? '⇠' : h.dir === 'out' ? '⇢' : '✕'} {h.text}</div>)}
        </div>
      </Panel>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={L('توصيلات ESP32-S3-DevKitC-1', 'ESP32-S3-DevKitC-1 pin mapping')}>
          <Table dense cols={[{ key: 'sig', label: L('الإشارة', 'Signal') }, { key: 'pin', label: 'GPIO' }, { key: 'bus', label: L('الناقل', 'Bus') }]} rows={PINOUT} />
        </Panel>
        <Panel title={L('خريطة سجلات Modbus-RTU (FC 03)', 'Modbus-RTU register map (FC 03)')}>
          <Table dense cols={[{ key: 'dev', label: L('الجهاز', 'Device') }, { key: 'reg', label: 'Register' }, { key: 'val', label: L('القيمة', 'Value') }, { key: 'fc', label: 'FC' }]} rows={MODBUS} />
          <p className="mt-2 text-[11px] text-ink3">{L('العناوين والمقاييس نموذجية؛ تُطابق مع ورقة بيانات كل حساس عند الشراء.', 'Addresses/scales are typical; match each sensor datasheet at procurement.')}</p>
        </Panel>
      </div>
      <Panel title={L('معايرة الحساسات', 'Sensor calibration')}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 text-[12px]">
            <div className="font-medium text-ink2">{L('حساس الرطوبة السعوي (من 21,312 قراءة حقيقية)', 'Capacitive soil probe (from 21,312 real readings)')}</div>
            <p className="font-mono text-ink3" dir="ltr">VWC% = {S.soil_probe_calibration.slope.toFixed(5)}·ADC + {S.soil_probe_calibration.intercept.toFixed(3)} (R² {S.soil_probe_calibration.r2.toFixed(3)})</p>
            <label className="flex items-center gap-2">ADC <input type="number" className="w-24 border border-line bg-panel2 px-2 py-1 font-mono text-ink" value={adc} onChange={(e) => setAdc(Number(e.target.value))} /></label>
            <p>→ <span className="font-mono text-ink">{vwc.toFixed(2)} %</span> <span className="text-ink3">({L('يُعاد ضبطه لتربة الموقع بعينة وزنية', 're-fit for site soil with a gravimetric sample')})</span></p>
          </div>
          <div className="space-y-2 text-[12px]">
            <div className="font-medium text-ink2">{L('معايرة pH بنقطتين (محاليل 7.00 و 4.00)', 'pH two-point calibration (7.00 & 4.00 buffers)')}</div>
            <label className="flex items-center gap-2">mV @ pH 7 <input type="number" className="w-24 border border-line bg-panel2 px-2 py-1 font-mono text-ink" value={ph7} onChange={(e) => setPh7(Number(e.target.value))} /></label>
            <label className="flex items-center gap-2">mV @ pH 4 <input type="number" className="w-24 border border-line bg-panel2 px-2 py-1 font-mono text-ink" value={ph4} onChange={(e) => setPh4(Number(e.target.value))} /></label>
            <p>{L('الميل', 'Slope')} <span className="font-mono text-ink">{phSlope.toFixed(2)} mV/pH</span> · {L('الكفاءة', 'efficiency')} <span className="font-mono text-ink">{((phSlope / 59.16) * 100).toFixed(1)}%</span> {Math.abs(phSlope / 59.16 - 1) > 0.08 ? <Pill tone="warn">{L('استبدلي القطب', 'replace electrode')}</Pill> : <Pill>{L('سليم', 'OK')}</Pill>}</p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
