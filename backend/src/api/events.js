/**
 * Kênh realtime Backend -> Web bằng Server-Sent Events (SSE).
 * Web mở GET /api/events một lần, sau đó backend tự đẩy mỗi thay đổi xuống:
 *   event: snapshot   toàn bộ trạng thái (gửi ngay khi Web vừa kết nối)
 *   event: env | slot | motion | light | fan | fire | device | broker
 * SSE chỉ chiều xuống; lệnh từ Web gửi lên bằng POST (xem api/routes.js).
 */
import { getSnapshot } from './snapshot.js';

const clients = new Set();

function send(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Mở một kết nối SSE cho trình duyệt. */
export function openEventStream(req, res, headers) {
  res.writeHead(200, {
    ...headers,
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // báo proxy của dịch vụ cloud không gom dữ liệu lại
  });
  res.write('retry: 3000\n\n'); // mất kết nối thì trình duyệt tự nối lại sau 3 giây
  send(res, 'snapshot', getSnapshot());
  clients.add(res);
  console.log(`[WEB] Dashboard đã kết nối (${clients.size} đang mở)`);

  const ping = setInterval(() => res.write(': ping\n\n'), 15000); // giữ kết nối không bị cắt
  req.on('close', () => {
    clearInterval(ping);
    clients.delete(res);
    console.log(`[WEB] Dashboard ngắt kết nối (${clients.size} đang mở)`);
  });
}

/** Đẩy một sự kiện tới mọi dashboard đang mở. */
export function broadcast(event, data) {
  for (const res of clients) send(res, event, data);
}
