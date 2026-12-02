import emailService from './email-service';
import { emailConst } from '../const/entity-const';

const resendService = {

	async webhooks(c, body) {
		// Mailtrap Webhook 格式：{ events: [{ event, message_id, ... }] }
		if (Array.isArray(body?.events)) {
			for (const evt of body.events) {
				await this.handleMailtrapEvent(c, evt);
			}
			return;
		}

		// 单条 Mailtrap 事件对象兜底
		if (body?.event && body?.message_id) {
			await this.handleMailtrapEvent(c, body);
			return;
		}

		// 兼容旧 Resend Webhook 格式
		if (body?.data?.email_id) {
			await this.handleResendEvent(c, body);
		}
	},

	async handleMailtrapEvent(c, evt) {
		if (!evt?.message_id) {
			return;
		}

		const params = {
			resendEmailId: evt.message_id,
			status: null,
			message: null
		};

		switch (evt.event) {
			case 'delivery':
				params.status = emailConst.status.DELIVERED;
				params.message = null;
				break;
			case 'spam':
				params.status = emailConst.status.COMPLAINED;
				params.message = null;
				break;
			case 'bounce':
				params.status = emailConst.status.BOUNCED;
				params.message = JSON.stringify({
					response: evt.response || null,
					response_code: evt.response_code || null,
					bounce_category: evt.bounce_category || null
				});
				break;
			case 'soft bounce':
				params.status = emailConst.status.DELAYED;
				params.message = JSON.stringify({
					response: evt.response || null,
					response_code: evt.response_code || null,
					bounce_category: evt.bounce_category || null
				});
				break;
			case 'reject':
			case 'suspension':
				params.status = emailConst.status.FAILED;
				params.message = evt.reason || evt.response || evt.event;
				break;
			default:
				// 忽略 open / click / unsubscribe 等非投递状态事件，正常返回 200
				return;
		}

		const emailRow = await emailService.updateEmailStatus(c, params);

		if (!emailRow) {
			console.warn(`mailtrap webhook: unknown message_id ${params.resendEmailId}, event ${evt.event}`);
		}
	},

	async handleResendEvent(c, body) {
		const params = {
			resendEmailId: body.data.email_id,
			status: emailConst.status.SENT
		};

		if (body.type === 'email.delivered') {
			params.status = emailConst.status.DELIVERED;
			params.message = null;
		}

		if (body.type === 'email.complained') {
			params.status = emailConst.status.COMPLAINED;
			params.message = null;
		}

		if (body.type === 'email.bounced') {
			params.status = emailConst.status.BOUNCED;
			params.message = JSON.stringify(body.data.bounce);
		}

		if (body.type === 'email.delivery_delayed') {
			params.status = emailConst.status.DELAYED;
			params.message = null;
		}

		if (body.type === 'email.failed') {
			params.status = emailConst.status.FAILED;
			params.message = body.data.failed.reason;
		}

		const emailRow = await emailService.updateEmailStatus(c, params);

		if (!emailRow) {
			console.warn(`resend webhook: unknown email_id ${params.resendEmailId}, type ${body.type}`);
		}
	}
};

export default resendService;
