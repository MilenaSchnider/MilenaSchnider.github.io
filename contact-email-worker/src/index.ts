/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

const corsHeaders = {
	'Access-Control-Allow-Origin': 'https://milenaschnider.ch',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
	'Access-Control-Allow-Headers': 'Content-Type',
};

/**Hilfsfunktion für CORS-Antworten */
function corsResponse(body: string, status = 200): Response {
	return new Response(body, {
		status,
		headers: {
			...corsHeaders,
			'Content-Type': 'text/plain; charset=utf-8',
		},
	});
}

export default {
	async fetch(request, env): Promise<Response> {
		/**"Nachricht versendet" Options-Anfragen und falsche Herkunft abweisen. */
		if (request.method === 'OPTIONS') {
			return new Response(null, {
				status: 204,
				headers: corsHeaders,
			});
		}

		const origin = request.headers.get('Origin');
		if (origin && origin !== 'https://milenaschnider.ch') {
			return corsResponse('Unzulässige Herkunft.', 403);
		}

		/**Rate-Limit-Prüfung */
		const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
		const { success } = await env.CONTACT_RATE_LIMIT.limit({
			key: ip,
		});

		if (!success) {
			return corsResponse('Zu viele Einsendungen. Bitte später erneut versuchen.', {
				status: 429,
			});
		}
		const formData = await request.formData();

		const name = String(formData.get('name') ?? '');
		const email = String(formData.get('email') ?? '');
		const message = String(formData.get('message') ?? '');

		/**Nachrichtenlänge prüfen 
		if (message.length > 5001) {
			return corsResponse('Die Nachricht darf höchstens 5000 Zeichen enthalten.', 400);
		}
		*/

		/**Turnstile-Token prüfen */
		const token = formData.get('cf-turnstile-response');

		if (typeof token !== 'string' || token.length === 0) {
			return corsResponse('Turnstile-Token fehlt.', { status: 400 });
		}

		const siteverifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				secret: env.TURNSTILE_SECRET,
				response: token,
			}),
		});

		if (!siteverifyResponse.ok) {
			return corsResponse('Turnstile-Prüfung ist nicht verfügbar.', { status: 503 });
		}

		const verification = (await siteverifyResponse.json()) as {
			success?: boolean;
			hostname?: string;
			action?: string;
		};

		if (!verification.success || verification.hostname !== 'milenaschnider.ch' || verification.action !== 'contact') {
			return corsResponse('Turnstile-Prüfung fehlgeschlagen.', { status: 403 });
		}

		/**Mail an mich senden */
		await env.EMAIL.send({
			to: env.CONTACT_TO,
			from: 'kontakt@milenaschnider.ch',
			replyTo: email,
			subject: `Kontaktformular: ${name}`,
			text: `Name: ${name}\nE-Mail: ${email}\nNachricht: ${message}`,
		});

		/**Mail an den Absender senden*/
		await env.EMAIL.send({
			to: email,
			from: 'kontakt@milenaschnider.ch',
			subject: 'Wir haben deine Nachricht erhalten',
			text: `Hallo ${name},\n\nVielen Dank für deine Nachricht. Ich melde mich bald bei dir.\n\nDeine Nachricht: ${message}\n\nLiebe Grüsse\nMilena Schnider`,
		});

		return corsResponse('Nachricht gesendet.');
	},
} satisfies ExportedHandler<Env>;
