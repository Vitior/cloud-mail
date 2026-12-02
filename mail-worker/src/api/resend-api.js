import resendService from '../service/resend-service';
import app from '../hono/hono';
app.post('/webhooks', async (c) => {
	try {
		const raw = await c.req.text();
		let body = {};
		if (raw.trim()) {
			try {
				body = JSON.parse(raw);
			} catch {
				// 兼容 Mailtrap JSON Lines 格式
				const events = raw
					.split('\n')
					.map(line => line.trim())
					.filter(Boolean)
					.map(line => JSON.parse(line));
				body = { events };
			}
		}
		await resendService.webhooks(c, body);
		return c.text('success', 200);
	} catch (e) {
		return c.text(e.message, 500);
	}
});
