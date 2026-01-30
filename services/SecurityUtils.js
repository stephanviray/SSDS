/**
 * Lightweight security helpers for client-side usage.
 * - sha256Hex: SHA-256 hashing that returns a lowercase hex string
 * - maskPhone: Masks a phone number, preserving only the last 4 digits
 */

/* eslint-disable */

// Minimal SHA-256 implementation in JS (public domain style)
// Adapted for readability and RN compatibility; avoid external deps.
function rightRotate(value, amount) {
	return (value >>> amount) | (value << (32 - amount));
}

function toUtf8Bytes(str) {
	const utf8 = [];
	for (let i = 0; i < str.length; i++) {
		let charcode = str.charCodeAt(i);
		if (charcode < 0x80) utf8.push(charcode);
		else if (charcode < 0x800) {
			utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
		} else if (charcode < 0xd800 || charcode >= 0xe000) {
			utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
		} else {
			i++;
			// surrogate pair
			charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
			utf8.push(0xf0 | (charcode >> 18), 0x80 | ((charcode >> 12) & 0x3f), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
		}
	}
	return new Uint8Array(utf8);
}

function bytesToHex(bytes) {
	const hex = [];
	for (let i = 0; i < bytes.length; i++) {
		hex.push((bytes[i] >>> 4).toString(16));
		hex.push((bytes[i] & 0x0f).toString(16));
	}
	return hex.join("");
}

export function sha256Hex(message) {
	const K = [
		0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
		0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
		0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
		0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
		0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
		0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
		0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
		0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
	];

	const bytes = toUtf8Bytes(message);
	const l = bytes.length * 8;
	// Pre-processing (padding)
	let withOne = new Uint8Array(bytes.length + 1);
	withOne.set(bytes, 0);
	withOne[bytes.length] = 0x80;

	let zeroBytes = (((56 - (withOne.length % 64)) + 64) % 64);
	const padded = new Uint8Array(withOne.length + zeroBytes + 8);
	padded.set(withOne, 0);

	// Append original length in bits as 64-bit big-endian
	const dv = new DataView(padded.buffer);
	const high = Math.floor(l / 0x100000000);
	const low = l & 0xffffffff;
	dv.setUint32(padded.length - 8, high);
	dv.setUint32(padded.length - 4, low);

	let h0 = 0x6a09e667,
		h1 = 0xbb67ae85,
		h2 = 0x3c6ef372,
		h3 = 0xa54ff53a,
		h4 = 0x510e527f,
		h5 = 0x9b05688c,
		h6 = 0x1f83d9ab,
		h7 = 0x5be0cd19;

	const w = new Array(64);
	for (let i = 0; i < padded.length; i += 64) {
		for (let t = 0; t < 16; t++) {
			w[t] = dv.getUint32(i + t * 4);
		}
		for (let t = 16; t < 64; t++) {
			const s0 = rightRotate(w[t - 15], 7) ^ rightRotate(w[t - 15], 18) ^ (w[t - 15] >>> 3);
			const s1 = rightRotate(w[t - 2], 17) ^ rightRotate(w[t - 2], 19) ^ (w[t - 2] >>> 10);
			w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
		}

		let a = h0,
			b = h1,
			c = h2,
			d = h3,
			e = h4,
			f = h5,
			g = h6,
			h = h7;

		for (let t = 0; t < 64; t++) {
			const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
			const ch = (e & f) ^ (~e & g);
			const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
			const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
			const maj = (a & b) ^ (a & c) ^ (b & c);
			const temp2 = (S0 + maj) >>> 0;

			h = g;
			g = f;
			f = e;
			e = (d + temp1) >>> 0;
			d = c;
			c = b;
			b = a;
			a = (temp1 + temp2) >>> 0;
		}

		h0 = (h0 + a) >>> 0;
		h1 = (h1 + b) >>> 0;
		h2 = (h2 + c) >>> 0;
		h3 = (h3 + d) >>> 0;
		h4 = (h4 + e) >>> 0;
		h5 = (h5 + f) >>> 0;
		h6 = (h6 + g) >>> 0;
		h7 = (h7 + h) >>> 0;
	}

	const hashBytes = new Uint8Array(32);
	const out = new DataView(hashBytes.buffer);
	out.setUint32(0, h0);
	out.setUint32(4, h1);
	out.setUint32(8, h2);
	out.setUint32(12, h3);
	out.setUint32(16, h4);
	out.setUint32(20, h5);
	out.setUint32(24, h6);
	out.setUint32(28, h7);
	return bytesToHex(hashBytes);
}

export function maskPhone(phone) {
	if (!phone) return '';
	const digits = String(phone).replace(/\D+/g, '');
	const last4 = digits.slice(-4);
	return digits.length > 4 ? `***-***-${last4}` : `***-${last4}`;
}

export function isHexSha256(candidate) {
	return typeof candidate === 'string' && candidate.length === 64 && /^[0-9a-f]+$/.test(candidate);
}

export default { sha256Hex, maskPhone, isHexSha256 };


