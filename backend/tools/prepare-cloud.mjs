// Run from the repository root with Node 22. Keep the LAN sketch intact.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { connect } from 'node:tls';
import { once } from 'node:events';
import mqtt from 'mqtt';

const cfg = parseEnv(readFileSync('.env.cloud.local', 'utf8'));
const { MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD } = cfg;
if (!/^mqtts:\/\/[a-z0-9.-]+:8883$/i.test(MQTT_URL) || !MQTT_USERNAME || !MQTT_PASSWORD)
  throw Error('Cần MQTT_URL=mqtts://hostname:8883, MQTT_USERNAME và MQTT_PASSWORD trong .env.cloud.local');
const host = new URL(MQTT_URL).hostname;
const socket = connect({host, port:8883, servername:host, rejectUnauthorized:true});
socket.setTimeout(12000, () => socket.destroy(Error('TLS timeout')));
await once(socket, 'secureConnect');
let cert = socket.getPeerCertificate(true);
socket.destroy();
while (cert.issuerCertificate && cert.issuerCertificate !== cert) cert = cert.issuerCertificate;
if (!cert.ca) throw Error('Không tìm thấy CA của broker');
const pem = '-----BEGIN CERTIFICATE-----\n' + cert.raw.toString('base64').match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----\n';
const client = await mqtt.connectAsync(MQTT_URL, {
  username: MQTT_USERNAME, password: MQTT_PASSWORD, connectTimeout: 12000, reconnectPeriod: 0
});
await client.endAsync();
let sketch = readFileSync('firmware/SmartGarage_Arduino/SmartGarage_Arduino.ino','utf8');
function replace(pattern, value) {
  if (!pattern.test(sketch)) throw Error('Sketch không khớp mẫu ' + pattern);
  sketch = sketch.replace(pattern, () => value);
}
for (const [name, value] of Object.entries({MQTT_HOST:host,MQTT_USER:MQTT_USERNAME,MQTT_PASS:MQTT_PASSWORD})) {
  replace(new RegExp('const char [*]' + name + ' = .*;', 'm'), 'const char *' + name + ' = ' + JSON.stringify(value) + ';');
}
replace(/#define MQTT_USE_TLS [01]/, '#define MQTT_USE_TLS 1');
replace(/const int MQTT_PORT = \d+;/, 'const int MQTT_PORT = 8883;');
replace(/netClient\.setInsecure\(\);.*/, 'configTime(0, 0, "pool.ntp.org", "time.google.com");\n  netClient.setCACert(' + JSON.stringify(pem) + ');');
const dir = 'firmware/SmartGarage_Cloud';
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/SmartGarage_Cloud.ino',sketch,{mode:0o600});
console.log('TLS và đăng nhập MQTT thành công. Đã tạo firmware/SmartGarage_Cloud/SmartGarage_Cloud.ino');
