//#region src/model.ts
var e = .025, t = .35, n = .75, r = 1 / 2048, i = [1, 3], a = .06, o = (e, t, n) => {
	let r = Math.min(1, Math.max(0, (n - e) / (t - e)));
	return r * r * (3 - 2 * r);
}, s = (e) => 1 - o(.9, 1, e), c = .7, l = -Math.PI / 2, u = .12;
function d(e, t, n, r) {
	let i = Math.hypot(t[0], t[1]);
	if (i >= 1) return 0;
	switch (e) {
		case 1: return s(i) * (.35 + 1.65 * o(.5, .95, i));
		case 2: {
			let e = 2 * Math.PI / 5, n = Math.atan2(t[1], t[0]) - l, r = n - e * Math.floor(n / e) - e / 2, a = Math.cos(e / 2) / Math.cos(r), s = a + (1 - a) * u;
			return 1 - o(.9 * s, s, i);
		}
		case 3: return s(i) * o(.45, .65, i);
		case 4: {
			let e = f(n, r);
			return Math.min(s(i), s(Math.hypot(t[0] - e[0], t[1] - e[1])));
		}
		default: return s(i);
	}
}
function f(e, t) {
	let n = (e[0] - .5) * t, r = e[1] - .5, i = Math.hypot(n, r);
	if (i < 1e-9) return [0, 0];
	let a = Math.min(1, i / (.5 * Math.hypot(t, 1)));
	return [n / i * a * c, r / i * a * c];
}
function p(e) {
	let t = 0, n = 0;
	for (let r = 0; r < 240; r++) for (let i = 0; i < 240; i++) {
		let a = [(r + .5) / 240 * 2 - 1, (i + .5) / 240 * 2 - 1];
		a[0] * a[0] + a[1] * a[1] >= 1 || (t += d(e, a, [.5, .5], 1), n++);
	}
	return t / n;
}
var m = [
	0,
	1,
	2,
	3,
	4
].map((e) => 1 / p(e)), h = (e) => Math.round(e * 1e4) / 1e4;
function g(e, t) {
	let n = Math.min(1, Math.max(0, t)), r = e + n / 2, i = e - n / 2;
	return r > 1 ? (r = 1, i = 1 - n) : i < 0 && (i = 0, r = n), {
		near: h(r),
		far: h(i)
	};
}
function _(e) {
	if (e.length === 0) return g(.5, a);
	let t = [...e].sort((e, t) => e - t), n = (e) => t[Math.floor(e * (t.length - 1))], r = n(.1), i = n(.9);
	return i - r < .06 ? g((i + r) / 2, a) : {
		near: h(i),
		far: h(r)
	};
}
function v(e, t, n, r, i) {
	let a = [], o = Math.max(0, Math.floor(Math.min(t, r) * e.width)), s = Math.min(e.width, Math.ceil(Math.max(t, r) * e.width)), c = Math.max(0, Math.floor(Math.min(n, i) * e.height)), l = Math.min(e.height, Math.ceil(Math.max(n, i) * e.height)), u = Math.max(1, Math.floor(Math.sqrt((s - o) * (l - c) / 4096)));
	for (let t = c; t < l; t += u) for (let n = o; n < s; n += u) a.push(e.data[t * e.width + n]);
	return a;
}
function ee(e) {
	let t = v(e, .35, .35, .65, .65).sort((e, t) => e - t);
	return g(t[Math.floor(t.length / 2)] ?? .5, a);
}
function te(e, t) {
	let n = Array(t).fill(0), r = e.data.length;
	if (r === 0) return n;
	for (let i = 0; i < r; i++) {
		let a = 1 - Math.min(1, Math.max(0, e.data[i]));
		n[Math.min(t - 1, Math.floor(a * t))] += 1 / r;
	}
	return n;
}
//#endregion
//#region src/params.ts
var y = "lens-blur", b = `${y}.blur`, x = "depth", ne = "method", re = "refine", S = (e) => `${b}.${e}`, C = {
	amount: S("amount"),
	near: S("near"),
	far: S("far"),
	shape: S("shape"),
	boost: S("boost"),
	view: S("view"),
	method: S(ne),
	refine: S(re)
}, w = [
	"circle",
	"bubble",
	"blade5",
	"ring",
	"cateye"
], ie = {
	circle: {
		label: "Circle",
		title: "Round, evenly lit discs, as from a wide-open lens"
	},
	bubble: {
		label: "Bubble",
		title: "Discs with a bright rim, as from an old or over-corrected lens"
	},
	blade5: {
		label: "5 blades",
		title: "Pentagons, as from a lens stopped down with five aperture blades"
	},
	ring: {
		label: "Ring",
		title: "Hollow rings, as from a mirror lens"
	},
	cateye: {
		label: "Cat eye",
		title: "Discs that narrow toward the frame's edges, as a fast lens's do"
	}
}, T = {
	scale: -100,
	offset: 100,
	unit: "%",
	decimals: 0
}, ae = (e) => Math.round(T.offset + T.scale * e), oe = (e) => `Near ${ae(e.near)}% · Far ${ae(e.far)}%`, E = {
	amount: 0,
	near: 1,
	far: .94,
	shape: 0,
	boost: 0
}, D = {
	amount: {
		min: 0,
		max: 100,
		step: 1
	},
	boost: {
		min: 0,
		max: 100,
		step: 1
	}
}, O = (e, t) => typeof e == "number" && Number.isFinite(e) ? e : t;
function k(e) {
	let t = Math.min(1, Math.max(0, O(e[C.near], E.near))), n = Math.min(t, Math.max(0, O(e[C.far], E.far)));
	return {
		amount: Math.min(100, Math.max(0, O(e[C.amount], E.amount))),
		near: t,
		far: n,
		shape: Math.min(w.length - 1, Math.max(0, Math.round(O(e[C.shape], E.shape)))),
		boost: Math.min(100, Math.max(0, O(e[C.boost], E.boost)))
	};
}
function A(e) {
	let t = e?.[C.method];
	return t === "model" || t === "simple" ? t : null;
}
//#endregion
//#region src/rt.ts
var j, M;
function se(e) {
	M = e, j = e.react;
}
//#endregion
//#region src/store.ts
var ce = .5, le = () => ({
	busy: null,
	error: null,
	hasModel: null,
	tool: "none",
	brushSize: M.develop.brush.defaults.size,
	brushFeather: M.develop.brush.defaults.feather,
	brushAmount: ce,
	brushPreview: !1,
	showDepth: !1,
	revision: 0
}), ue = null;
function N() {
	return ue ??= M.stores.create()(le), ue;
}
function de() {
	ue = null;
}
function fe(e) {
	return e === "download" ? "Downloading the depth model" : e === "estimate" ? "Estimating depth" : null;
}
//#endregion
//#region src/actions.ts
var P = null, F = null;
function pe(e, t) {
	P = e, F = t;
}
function me() {
	P = null, F = null;
}
function I() {
	if (!P) throw Error("Lens Blur isn't running.");
	return P;
}
function he() {
	return P;
}
var ge = (e) => e instanceof Error ? e.message : String(e);
async function _e() {
	let e = await I().hasModel();
	N().setState({ hasModel: e });
}
async function L(e, t = {}) {
	let n = N();
	if (!n.getState().busy) {
		n.setState({ error: null });
		try {
			e === "model" && !await I().hasModel() && (n.setState({ busy: "download" }), await I().downloadModel(), n.setState({ hasModel: !0 })), n.setState({ busy: "estimate" }), await I().estimateOpen(e, t);
		} catch (e) {
			n.setState({ error: ge(e) });
		} finally {
			n.setState({ busy: null });
		}
	}
}
var ve = {
	size: "brushSize",
	feather: "brushFeather",
	opacity: "brushAmount"
};
function ye(e, t) {
	let n = N().getState();
	if (n.tool !== "nearer" && n.tool !== "further") return !1;
	let r = M.develop.brush.step(e, {
		size: n.brushSize,
		feather: n.brushFeather,
		opacity: n.brushAmount
	}), i = r && r.key !== "flow" ? ve[r.key] : null;
	return !r || !i ? !1 : (t && N().setState({ [i]: r.value }), !0);
}
function be(e) {
	N().setState({ tool: e }), e === "none" || !F ? M.develop.setCanvasTool(null) : M.develop.setCanvasTool({
		overlay: F,
		zoomable: !0,
		onEscape: () => N().setState({ tool: "none" }),
		onAction: (e) => ye(e, !0),
		wants: (e) => ye(e, !1)
	});
}
function xe(e) {
	N().setState({ showDepth: e }), M.develop.setViewValues(e ? { [C.view]: 1 } : null);
}
function Se(e, t) {
	let n = M.stores.useDevelopStore.getState();
	n.setDynParams({
		[C.near]: e.near,
		[C.far]: e.far
	}), n.commitEdit(t, { detail: oe(e) });
}
function Ce(e, t) {
	let n = I().openMap();
	if (!n) return;
	let r = .006, i = v(n, e - r, t - r * (n.width / n.height), e + r, t + r * (n.width / n.height)).sort((e, t) => e - t), o = i[Math.floor(i.length / 2)];
	if (o === void 0) return;
	let s = k(M.stores.useDevelopStore.getState().paramBag);
	Se(g(o, Math.max(a, s.near - s.far)), "Lens Blur focus");
}
function we(e, t, n, r) {
	let i = I().openMap();
	i && Se(_(v(i, e, t, n, r)), "Lens Blur focus");
}
function Te(e) {
	I().refine(e).catch((e) => N().setState({ error: ge(e) }));
}
async function Ee(e, t) {
	try {
		await I().refine(e, t);
	} catch (e) {
		N().setState({ error: ge(e) });
	}
}
function De() {
	return M.stores.useDevelopStore.getState().paramBag[C.refine];
}
//#endregion
//#region src/depth/map.ts
var Oe = 1024;
function ke(e, t) {
	let n = new Float32Array(e * t);
	for (let r = 0; r < t; r++) n.fill(t > 1 ? r / (t - 1) : .5, r * e, (r + 1) * e);
	return {
		width: e,
		height: t,
		data: n
	};
}
function Ae(e, t, n) {
	let r = new Float32Array(t * n), i = e.width / t, a = e.height / n;
	for (let o = 0; o < n; o++) {
		let n = Math.min(e.height - 1, Math.max(0, (o + .5) * a - .5)), s = Math.floor(n), c = Math.min(e.height - 1, s + 1), l = n - s;
		for (let n = 0; n < t; n++) {
			let a = Math.min(e.width - 1, Math.max(0, (n + .5) * i - .5)), u = Math.floor(a), d = Math.min(e.width - 1, u + 1), f = a - u, p = e.data[s * e.width + u] * (1 - f) + e.data[s * e.width + d] * f, m = e.data[c * e.width + u] * (1 - f) + e.data[c * e.width + d] * f;
			r[o * t + n] = p * (1 - l) + m * l;
		}
	}
	return {
		width: t,
		height: n,
		data: r
	};
}
function je(e, t) {
	let n = Math.min(1, Oe / Math.max(e, t));
	return {
		width: Math.max(1, Math.round(e * n)),
		height: Math.max(1, Math.round(t * n))
	};
}
function Me(e) {
	let t = new Float32Array(e.data.length);
	for (let n = 0; n < t.length; n++) t[n] = .5 + .5 * Math.min(1, Math.max(0, e.data[n]));
	return {
		data: t,
		width: e.width,
		height: e.height,
		format: "r16f",
		version: 1
	};
}
//#endregion
//#region src/depth/depth-worker.ts?worker&inline
var Ne = "(function(){function e(e,t,n){let r=new Float32Array(t*n),i=e.width/t,a=e.height/n;for(let o=0;o<n;o++){let n=Math.min(e.height-1,Math.max(0,(o+.5)*a-.5)),s=Math.floor(n),c=Math.min(e.height-1,s+1),l=n-s;for(let n=0;n<t;n++){let a=Math.min(e.width-1,Math.max(0,(n+.5)*i-.5)),u=Math.floor(a),d=Math.min(e.width-1,u+1),f=a-u,p=e.data[s*e.width+u]*(1-f)+e.data[s*e.width+d]*f,m=e.data[c*e.width+u]*(1-f)+e.data[c*e.width+d]*f;r[o*t+n]=p*(1-l)+m*l}}return{width:t,height:n,data:r}}function t(e){let t=Float32Array.from(e).sort(),n=t[Math.floor(.01*(t.length-1))]??0,r=t[Math.floor(.99*(t.length-1))]??1,i=r-n>1e-6?r-n:1,a=new Float32Array(e.length);for(let t=0;t<e.length;t++)a[t]=Math.min(1,Math.max(0,(e[t]-n)/i));return a}function n(e,t){let n=Math.min(1,1024/Math.max(e,t));return{width:Math.max(1,Math.round(e*n)),height:Math.max(1,Math.round(t*n))}}let r=[.485,.456,.406],i=[.229,.224,.225],a=e=>Math.max(14,Math.round(e/14)*14);function o(e,t){let n=518/Math.min(e,t);return Math.max(e,t)*n>924&&(n=924/Math.max(e,t)),{width:a(e*n),height:a(t*n)}}function s(t,n,a){let s=o(n,a),c=s.width*s.height,l=new Float32Array(3*c);for(let o=0;o<3;o++){let u={width:n,height:a,data:new Float32Array(n*a)};for(let e=0;e<n*a;e++)u.data[e]=t[4*e+o]/255;let d=e(u,s.width,s.height);for(let e=0;e<c;e++)l[o*c+e]=(d.data[e]-r[o])/i[o]}return{data:l,...s}}function c(r,i,a,o,s){let c=n(o,s);return e({width:i,height:a,data:t(r)},c.width,c.height)}let l=null,u=null,d=(e,t=[])=>postMessage(e,{transfer:t}),f=e=>e instanceof Error?e.message:String(e);async function p(e){l=await import(\n/* @vite-ignore */\ne.ortUrl),l.env.wasm.wasmPaths=e.wasmBase,l.env.wasm.proxy=!1,l.env.wasm.numThreads=e.threads,l.env.wasm.initTimeout=e.initTimeoutMs,u=await l.InferenceSession.create(new Uint8Array(e.model),{executionProviders:[`wasm`]})}async function m(e){if(!l||!u)throw Error(`the depth model isn't loaded`);let t=s(e.rgba,e.width,e.height),n=new l.Tensor(`float32`,t.data,[1,3,t.height,t.width]),r=(await u.run({[u.inputNames[0]]:n}))[u.outputNames[0]],[i,a]=r.dims.slice(-2),o=c(Float32Array.from(r.data),a,i,e.width,e.height);d({kind:`depth`,id:e.id,width:o.width,height:o.height,data:o.data},[o.data.buffer])}onmessage=e=>{let t=e.data;t.kind===`init`?p(t).then(()=>d({kind:`ready`}),e=>d({kind:`error`,message:f(e)})):m(t).catch(e=>d({kind:`error`,id:t.id,message:f(e)}))}})();\n//# sourceMappingURL=depth-worker-hJqgqJQ4.js.map", Pe = typeof self < "u" && self.Blob && new Blob(["(self.URL || self.webkitURL).revokeObjectURL(self.location.href);", Ne], { type: "text/javascript;charset=utf-8" });
function Fe(e) {
	let t;
	try {
		if (t = Pe && (self.URL || self.webkitURL).createObjectURL(Pe), !t) throw "";
		let n = new Worker(t, { name: e?.name });
		return n.addEventListener("error", () => {
			(self.URL || self.webkitURL).revokeObjectURL(t);
		}), n;
	} catch {
		return new Worker("data:text/javascript;charset=utf-8," + encodeURIComponent(Ne), { name: e?.name });
	}
}
//#endregion
//#region src/depth/estimator.ts
function Ie(e) {
	let t = je(e.width, e.height);
	return ke(t.width, t.height);
}
function Le(e, t) {
	let n = je(t.width, t.height);
	return e.width === n.width && e.height === n.height ? e : Ae(e, n.width, n.height);
}
function Re() {
	return typeof crossOriginIsolated > "u" || !crossOriginIsolated ? 1 : Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
}
var ze = {
	initMs: 6e4,
	runMs: 18e4,
	idleMs: 6e4
}, R = (e) => Error(e), Be = class {
	options;
	worker = null;
	starting = null;
	queue = Promise.resolve();
	idle = null;
	next = 1;
	open;
	times;
	constructor(e) {
		this.options = e, this.open = e.open ?? (() => new Fe({ name: "Lens Blur depth" })), this.times = e.times ?? ze;
	}
	async startWith(e) {
		let t = await this.options.loadModel(), n = this.open(), r = M.assetUrl("dist/ort/ort.wasm.min.mjs"), i = {
			kind: "init",
			ortUrl: r,
			wasmBase: new URL(".", r).href,
			threads: e,
			initTimeoutMs: this.times.initMs,
			model: t
		};
		try {
			return await new Promise((e, r) => {
				let a = setTimeout(() => r(R("The depth model took too long to load.")), this.times.initMs + 5e3);
				n.onmessage = ({ data: t }) => {
					clearTimeout(a), t.kind === "ready" ? e() : r(R(`The depth model wouldn't load: ${t.kind === "error" ? t.message : "no answer"}`));
				}, n.onerror = (e) => {
					clearTimeout(a), r(R(`The depth model's worker stopped: ${e.message || "unknown error"}`));
				}, n.postMessage(i, [t]);
			}), n;
		} catch (e) {
			throw n.terminate(), e;
		}
	}
	ready() {
		if (this.worker) return Promise.resolve(this.worker);
		let e = this.options.threads ?? Re();
		return this.starting ??= this.startWith(e).catch((t) => e > 1 ? this.startWith(1) : Promise.reject(t)).then((e) => this.worker = e).finally(() => this.starting = null), this.starting;
	}
	run(e, t) {
		let n = this.next++, r = t.data.slice();
		return new Promise((i, a) => {
			let o = setTimeout(() => {
				this.stop(), a(R("The depth estimate took too long and was stopped."));
			}, this.times.runMs);
			e.onmessage = ({ data: e }) => {
				e.kind !== "ready" && e.id === n && (clearTimeout(o), e.kind === "depth" ? i({
					width: e.width,
					height: e.height,
					data: e.data
				}) : a(R(`The depth estimate failed: ${e.message}`)));
			}, e.onerror = (e) => {
				clearTimeout(o), this.stop(), a(R(`The depth model's worker stopped: ${e.message || "unknown error"}`));
			};
			let s = {
				kind: "run",
				id: n,
				rgba: r,
				width: t.width,
				height: t.height
			};
			e.postMessage(s, [r.buffer]);
		});
	}
	estimate(e) {
		let t = this.queue.then(async () => {
			this.idle && clearTimeout(this.idle);
			try {
				return await this.run(await this.ready(), e);
			} finally {
				this.idle = setTimeout(() => this.stop(), this.times.idleMs);
			}
		});
		return this.queue = t.catch(() => void 0), t;
	}
	stop() {
		this.worker?.terminate(), this.worker = null;
	}
	dispose() {
		this.idle && clearTimeout(this.idle), this.stop();
	}
}, z = {
	url: "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx",
	sha256: "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
	bytes: 27258801
}, Ve = 9e5;
async function He(e) {
	let t = new Uint8Array(await crypto.subtle.digest("SHA-256", e));
	return Array.from(t, (e) => e.toString(16).padStart(2, "0")).join("");
}
async function Ue(e, t) {
	let n;
	try {
		n = await e.fetch(z.url, { timeoutMs: Ve });
	} catch (e) {
		throw Error(`The depth model couldn't be downloaded: ${e instanceof Error ? e.message : String(e)}`);
	}
	if (!n.ok) throw Error(`The depth model couldn't be downloaded (the server answered ${n.status}).`);
	let r = await n.arrayBuffer();
	if (await He(r) !== z.sha256) throw Error("The downloaded depth model isn't the expected file, so it wasn't used.");
	await t.putModel(z.sha256, r);
}
async function We(e) {
	let t = await e.getModel(z.sha256);
	if (!t) throw Error("Lens Blur's depth model isn't downloaded yet: choose Estimate depth in its panel.");
	if (await He(t) !== z.sha256) throw await e.deleteModel(z.sha256), Error("Lens Blur's kept depth model was damaged and has been removed: choose Estimate depth to download it again.");
	return t;
}
//#endregion
//#region src/depth/strokes.ts
var Ge = .25, Ke = (e) => typeof e == "number" && Number.isFinite(e);
function B(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (typeof n != "object" || !n) continue;
		let { dir: e, amount: r, feather: i, dabs: a } = n;
		(e === 1 || e === -1) && Ke(r) && Ke(i) && Array.isArray(a) && a.length % 3 == 0 && a.every(Ke) && t.push({
			dir: e,
			amount: Math.min(1, Math.max(0, r)),
			feather: Math.min(1, Math.max(0, i)),
			dabs: a
		});
	}
	return t;
}
function qe(e, t) {
	if (e >= 1) return 0;
	let n = 1 - t;
	if (e <= n) return 1;
	let r = (e - n) / (1 - n);
	return 1 - r * r * (3 - 2 * r);
}
function V(e, t) {
	if (t.length === 0) return e;
	let { width: n, height: r } = e, i = Float32Array.from(e.data), a = new Float32Array(n * r);
	for (let e of t) {
		a.fill(0);
		let t = n, o = r, s = -1, c = -1;
		for (let i = 0; i + 2 < e.dabs.length; i += 3) {
			let l = e.dabs[i] * n - .5, u = e.dabs[i + 1] * r - .5, d = Math.max(.5, e.dabs[i + 2] * r), f = Math.max(0, Math.floor(l - d)), p = Math.min(n - 1, Math.ceil(l + d)), m = Math.max(0, Math.floor(u - d)), h = Math.min(r - 1, Math.ceil(u + d));
			t = Math.min(t, f), o = Math.min(o, m), s = Math.max(s, p), c = Math.max(c, h);
			for (let t = m; t <= h; t++) for (let r = f; r <= p; r++) {
				let i = qe(Math.hypot(r - l, t - u) / d, e.feather), o = t * n + r;
				i > a[o] && (a[o] = i);
			}
		}
		let l = e.dir * e.amount * Ge;
		for (let e = o; e <= c; e++) for (let r = t; r <= s; r++) {
			let t = e * n + r;
			a[t] > 0 && (i[t] = Math.min(1, Math.max(0, i[t] + l * a[t])));
		}
	}
	return {
		width: n,
		height: r,
		data: i
	};
}
function Je(e) {
	let t = 2166136261;
	for (let n = 0; n < e.length; n++) t ^= e.charCodeAt(n), t = Math.imul(t, 16777619);
	return (t >>> 0).toString(36);
}
var Ye = (e) => Math.round(e * 1e5) / 1e5, Xe = "depth-model", Ze = 826557004, H = 16, Qe = (e) => parseInt(Je(e), 36) >>> 0;
function $e(e, t) {
	let n = new Uint8Array(H + 2 * e.data.length), r = new DataView(n.buffer);
	r.setUint32(0, Ze, !0), r.setUint16(4, e.width, !0), r.setUint16(6, e.height, !0), r.setUint32(8, Qe(t), !0);
	for (let t = 0; t < e.data.length; t++) r.setUint16(H + 2 * t, Math.round(Math.min(1, Math.max(0, e.data[t])) * 65535), !0);
	return n;
}
function et(e, t) {
	if (!e || e.byteLength < H) return null;
	let n = new DataView(e.buffer, e.byteOffset, e.byteLength);
	if (n.getUint32(0, !0) !== Ze || n.getUint32(8, !0) !== Qe(t)) return null;
	let r = n.getUint16(4, !0), i = n.getUint16(6, !0);
	if (r === 0 || i === 0 || e.byteLength !== H + 2 * r * i) return null;
	let a = new Float32Array(r * i);
	for (let e = 0; e < a.length; e++) a[e] = n.getUint16(H + 2 * e, !0) / 65535;
	return {
		width: r,
		height: i,
		data: a
	};
}
//#endregion
//#region src/controller.ts
function U(e) {
	return `${e.copyOf ?? e.id}|${e.relPath}|${e.fileSize}|${e.rotation ?? 0}`;
}
var tt = (e, t, n) => `${e}|${t}|${JSON.stringify(n)}`, nt = 6, rt = "Lens Blur has no depth for this photo yet: open it in Develop to estimate it.", it = class extends Error {
	constructor() {
		super("The photo is still loading.");
	}
}, at = {
	model: "Estimated",
	simple: "Simple"
}, ot = class {
	host;
	store;
	makeEstimator;
	bases = /* @__PURE__ */ new Map();
	making = /* @__PURE__ */ new Map();
	kept = /* @__PURE__ */ new Set();
	listeners = /* @__PURE__ */ new Set();
	errorListeners = /* @__PURE__ */ new Set();
	estimator = null;
	shown = null;
	version = 0;
	syncing = null;
	syncAgain = !1;
	constructor(e, t, n = (e) => new Be({ loadModel: e })) {
		this.host = e, this.store = t, this.makeEstimator = n;
	}
	onChange(e) {
		return this.listeners.add(e), () => this.listeners.delete(e);
	}
	onError(e) {
		return this.errorListeners.add(e), () => this.errorListeners.delete(e);
	}
	changed() {
		for (let e of this.listeners) e();
	}
	hasModel() {
		return this.store.hasModel(z.sha256).catch(() => !1);
	}
	downloadModel() {
		return Ue(this.host.network, this.store);
	}
	remember(e, t) {
		for (this.bases.delete(e), this.bases.set(e, t); this.bases.size > nt;) this.bases.delete(this.bases.keys().next().value);
	}
	base(e, t, n, r = !1) {
		let i = `${t}|${U(e)}`, a = this.bases.get(i);
		if (a) return this.remember(i, a), Promise.resolve(a);
		let o = `${i}|${r}`, s = this.making.get(o);
		if (s) return s;
		let c = this.make(e, t, n, r);
		return this.making.set(o, c), c.then((e) => {
			this.making.delete(o), this.remember(i, e);
		}, () => this.making.delete(o)), c;
	}
	async make(e, t, n, r) {
		let i = e.id === this.host.openPhotoId();
		if (t === "simple") {
			if (i && !n && !r) throw new it();
			let t = n ?? await this.host.renderPixels(e.id);
			if (!t) throw Error("Lens Blur couldn't read the photo to make its depth.");
			return Ie(t);
		}
		let a = U(e);
		for (let t of e.copyOf ? [e.id, e.copyOf] : [e.id]) {
			let n = et(await this.host.photoData(Xe, t).catch(() => null), a);
			if (n) return t === e.id && this.kept.add(`${e.id}|${a}`), n;
		}
		if (!n) throw i ? new it() : /* @__PURE__ */ Error(rt);
		if (!await this.hasModel()) throw Error("Lens Blur's depth model isn't downloaded yet: choose Estimate depth in its panel.");
		return this.estimator ??= this.makeEstimator(() => We(this.store)), Le(await this.estimator.estimate(n), n);
	}
	provide = async (e, t) => {
		let n = this.host.photo(e);
		if (!n) return null;
		let r = e === this.host.openPhotoId(), i = r ? this.host.openBag() : await this.host.savedBag(e), a = A(i);
		if (!a) {
			if (k(i ?? {}).amount >= .5) throw Error(rt);
			return null;
		}
		let o = await this.base(n, a, r ? this.host.sourcePixels() : null, !0);
		return t.aborted ? null : Me(V(o, B(i?.[C.refine])));
	};
	async depthOf(e) {
		let t = this.host.photo(e);
		if (!t) return null;
		let n = e === this.host.openPhotoId(), r = n ? this.host.openBag() : await this.host.savedBag(e), i = A(r);
		if (!i) return null;
		let a = B(r?.[C.refine]), o = this.shown;
		if (n && o?.photoId === e && o.sig === tt(i, U(t), a)) return o.map;
		try {
			return V(await this.base(t, i, n ? this.host.sourcePixels() : null), a);
		} catch {
			return null;
		}
	}
	syncOpen() {
		return this.syncAgain = !0, this.syncing ||= (async () => {
			for (; this.syncAgain;) {
				this.syncAgain = !1;
				try {
					await this.syncOnce();
				} catch (e) {
					if (e instanceof it) continue;
					let t = e instanceof Error ? e.message : String(e);
					for (let e of this.errorListeners) e(t);
				}
			}
			this.syncing = null;
		})(), this.syncing;
	}
	async syncOnce() {
		let e = this.host.openPhotoId();
		this.shown && this.shown.photoId !== e && (this.host.setTexture(this.shown.photoId, null), this.shown = null, this.changed());
		let t = e ? this.host.photo(e) : void 0, n = this.host.openBag(), r = A(n);
		if (!t || !r) {
			this.shown && (this.host.setTexture(this.shown.photoId, null), this.shown = null, this.changed());
			return;
		}
		let i = B(n[C.refine]), a = U(t), o = tt(r, a, i);
		if (this.shown?.sig === o) return;
		let s = await this.base(t, r, this.host.sourcePixels());
		if (this.host.openPhotoId() !== t.id) return;
		let c = V(s, i);
		this.host.setTexture(t.id, {
			...Me(c),
			version: ++this.version
		}), this.shown = {
			photoId: t.id,
			sig: o,
			map: c
		}, r === "model" && !this.kept.has(`${t.id}|${a}`) && (this.host.putOpenPhotoData(Xe, $e(s, a)), this.kept.add(`${t.id}|${a}`)), this.changed();
	}
	openPhoto() {
		let e = this.host.openPhotoId(), t = e ? this.host.photo(e) : void 0;
		if (!t) throw Error("Open a photo in Develop first.");
		return t;
	}
	openMethod() {
		return A(this.host.openBag());
	}
	async estimateOpen(e, { startBlur: t = !0 } = {}) {
		let n = this.openPhoto(), r = this.host.sourcePixels();
		if (!r) throw Error("The photo is still loading: try again in a moment.");
		let i = await this.base(n, e, r);
		if (this.host.openPhotoId() !== n.id) return;
		let a = this.host.openBag(), o = { [C.method]: e }, s = `${at[e]} depth`;
		if (t && k(a).amount === 0) {
			let e = ee(V(i, B(a[C.refine])));
			Object.assign(o, {
				[C.amount]: 50,
				[C.near]: e.near,
				[C.far]: e.far
			}), s += ` · Blur 50% · ${oe(e)}`;
		}
		this.host.setBag(o), await this.host.commit("Lens Blur depth", s);
	}
	async refine(e, t) {
		this.openPhoto(), this.host.setBag({ [C.refine]: e.length > 0 ? e : void 0 }), t && await this.host.commit(t);
	}
	openMap() {
		return this.shown && this.shown.photoId === this.host.openPhotoId() ? this.shown.map : null;
	}
	histogram(e) {
		let t = this.openMap();
		return t ? te(t, e) : null;
	}
	dispose() {
		this.shown && this.host.setTexture(this.shown.photoId, null), this.estimator?.dispose(), this.estimator = null, this.listeners.clear(), this.errorListeners.clear(), this.bases.clear(), this.shown = null;
	}
}, st = "depth", W = Object.freeze({
	far: 0,
	near: 1,
	farFalloff: .1,
	nearFalloff: .1
}), ct = .1, lt = .006, G = (e, t) => typeof e == "number" && Number.isFinite(e) ? Math.min(1, Math.max(0, e)) : t;
function K(e) {
	let t = G(e.near, W.near), n = {
		far: Math.min(t, G(e.far, W.far)),
		near: t,
		farFalloff: G(e.farFalloff, W.farFalloff),
		nearFalloff: G(e.nearFalloff, W.nearFalloff)
	}, r = e.pick;
	return typeof r?.u == "number" && typeof r.v == "number" && Number.isFinite(r.u) && Number.isFinite(r.v) && (n.pick = {
		u: r.u,
		v: r.v
	}), n;
}
function ut(e, t, n) {
	let r = Math.min(1, Math.max(0, (n - e) / (t - e)));
	return r * r * (3 - 2 * r);
}
function dt(e, t) {
	let n = Math.max(t.farFalloff, 1e-4), r = Math.max(t.nearFalloff, 1e-4), i = new Uint8Array(e.data.length);
	for (let a = 0; a < i.length; a++) {
		let o = e.data[a], s = ut(t.far - n, t.far, o) * (1 - ut(t.near, t.near + r, o));
		i[a] = Math.round(s * 255);
	}
	return {
		width: e.width,
		height: e.height,
		data: i
	};
}
function ft(e, t, n) {
	let r = lt * (e.width / e.height), i = v(e, n.u - lt, n.v - r, n.u + lt, n.v + r).sort((e, t) => e - t), a = i[Math.floor(i.length / 2)];
	if (a === void 0) return t;
	let o = {
		u: n.u,
		v: n.v
	};
	if (n.shift) return {
		...t,
		far: Math.min(t.far, h(a)),
		near: Math.max(t.near, h(a)),
		pick: o
	};
	let s = t.near - t.far, c = g(a, s >= .999 ? ct : s);
	return {
		...t,
		far: c.far,
		near: c.near,
		pick: o
	};
}
//#endregion
//#region src/DepthRangeControls.tsx
var q = {
	estimate: "Estimate how far away each part of the photo is, for this mask. The first time, this downloads the depth model (Depth Anything V2 Small, about 27 MB) and keeps it.",
	far: "The farthest depth the mask takes in. Click the photo to centre the range on what you clicked; Shift-click to widen it.",
	near: "The nearest depth the mask takes in.",
	farFalloff: "How gradually the mask fades out beyond its far edge.",
	nearFalloff: "How gradually the mask fades out in front of its near edge."
}, J = (e) => Math.round(e * 100);
function pt({ values: e, setValues: t, commit: n }) {
	let { Slider: r } = M.components, { Button: i, ProgressBar: a, Stack: o, Text: s } = M.ui, c = M.stores.useDevelopStore((e) => A(e.paramBag)), l = N()();
	if (!c) {
		let e = fe(l.busy);
		return /* @__PURE__ */ j.createElement(o, { gap: 6 }, /* @__PURE__ */ j.createElement(i, {
			variant: "primary",
			size: "sm",
			title: q.estimate,
			disabled: !!l.busy,
			onClick: () => void L("model", { startBlur: !1 })
		}, "Estimate depth"), e && /* @__PURE__ */ j.createElement(a, { indeterminate: !0 }), l.error && /* @__PURE__ */ j.createElement(s, { tone: "secondary" }, l.error));
	}
	let u = K(e), d = (e) => t(e), f = () => n("Depth Range");
	return /* @__PURE__ */ j.createElement(o, { gap: 2 }, /* @__PURE__ */ j.createElement(r, {
		label: "Far",
		title: q.far,
		value: J(u.far),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: J(W.far),
		onChange: (e) => d({ far: Math.min(e / 100, u.near) }),
		onCommit: f
	}), /* @__PURE__ */ j.createElement(r, {
		label: "Near",
		title: q.near,
		value: J(u.near),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: J(W.near),
		onChange: (e) => d({ near: Math.max(e / 100, u.far) }),
		onCommit: f
	}), /* @__PURE__ */ j.createElement(r, {
		label: "Far Falloff",
		title: q.farFalloff,
		value: J(u.farFalloff),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: J(W.farFalloff),
		onChange: (e) => d({ farFalloff: e / 100 }),
		onCommit: f
	}), /* @__PURE__ */ j.createElement(r, {
		label: "Near Falloff",
		title: q.nearFalloff,
		value: J(u.nearFalloff),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: J(W.nearFalloff),
		onChange: (e) => d({ nearFalloff: e / 100 }),
		onCommit: f
	}));
}
//#endregion
//#region src/depth-mask.ts
function mt(e) {
	return {
		name: st,
		label: "Depth Range",
		icon: "◒",
		commitLabel: "Depth Range Pick",
		create: () => ({ ...W }),
		onPoint: (t, n) => {
			let r = e.openMap();
			return r ? ft(r, K(t), n) : null;
		},
		markers: (e) => {
			let t = K(e).pick;
			return t ? [t] : [];
		},
		Controls: pt,
		coverage: async ({ photoId: t, values: n, signal: r }) => {
			if (r.aborted) return null;
			let i = await e.depthOf(t);
			return i && !r.aborted ? dt(i, K(n)) : null;
		}
	};
}
//#endregion
//#region src/depth/store.ts
var ht = "lens-blur", gt = "models";
function Y(e) {
	return new Promise((t, n) => {
		e.onsuccess = () => t(e.result), e.onerror = () => n(e.error ?? /* @__PURE__ */ Error("IndexedDB request failed"));
	});
}
function _t() {
	let e = null, t = () => e ??= new Promise((t, n) => {
		let r = indexedDB.open(ht, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(gt), r.onsuccess = () => t(r.result), r.onerror = () => {
			e = null, n(r.error ?? /* @__PURE__ */ Error("IndexedDB wouldn't open"));
		};
	}), n = async (e) => (await t()).transaction(gt, e).objectStore(gt);
	return {
		hasModel: async (e) => await Y((await n("readonly")).count(e)) > 0,
		getModel: async (e) => {
			let t = await Y((await n("readonly")).get(e));
			return t instanceof ArrayBuffer ? t : null;
		},
		putModel: async (e, t) => void await Y((await n("readwrite")).put(t, e)),
		deleteModel: async (e) => void await Y((await n("readwrite")).delete(e))
	};
}
//#endregion
//#region src/Overlay.tsx
function vt(e) {
	let { toImage: t, radiusToScreen: n } = M.develop.useDevelopOverlay(), r = N()(), i = j.useRef(null), [a, o] = j.useState(null), [s, c] = j.useState(null), l = r.tool === "nearer" || r.tool === "further";
	j.useEffect(() => M.develop.setCanvasCursor("crosshair", { priority: 20 }), []);
	let u = n ? n(r.brushSize) : 0, d = (e) => {
		if (!t) return null;
		let n = t(e.x, e.y);
		return [
			Ye(n.x),
			Ye(n.y),
			Ye(r.brushSize)
		];
	}, f = (e) => {
		if (e.button !== 0 || !i.current) return;
		let t = M.develop.framePoint(i.current, e.clientX, e.clientY);
		if (i.current.setPointerCapture(e.pointerId), !l) {
			o({
				kind: "focus",
				from: t,
				to: t
			});
			return;
		}
		let n = d(t);
		if (!n) return;
		let a = {
			dir: r.tool === "nearer" ? 1 : -1,
			amount: r.brushAmount,
			feather: r.brushFeather,
			dabs: n
		}, s = B(De());
		o({
			kind: "paint",
			stroke: a,
			before: s,
			last: t
		}), Te([...s, a]);
	}, p = (e) => {
		if (!i.current) return;
		let t = M.develop.framePoint(i.current, e.clientX, e.clientY);
		if (c(t), !a) return;
		if (a.kind === "focus") {
			o({
				...a,
				to: t
			});
			return;
		}
		if (Math.hypot(t.x - a.last.x, t.y - a.last.y) < Math.max(2, u * .25)) return;
		let n = d(t);
		if (!n) return;
		let r = {
			...a.stroke,
			dabs: [...a.stroke.dabs, ...n]
		};
		o({
			...a,
			stroke: r,
			last: t
		}), Te([...a.before, r]);
	}, m = () => {
		let e = a;
		if (o(null), !e || !t) return;
		if (e.kind === "paint") {
			Ee([...e.before, e.stroke], e.stroke.dir > 0 ? "Lens Blur: Nearer" : "Lens Blur: Further");
			return;
		}
		let n = t(e.from.x, e.from.y);
		if (Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y) < 4) {
			Ce(n.x, n.y);
			return;
		}
		let r = t(e.to.x, e.to.y);
		we(n.x, n.y, r.x, r.y);
	}, h = a?.kind === "focus" ? {
		left: Math.min(a.from.x, a.to.x),
		top: Math.min(a.from.y, a.to.y),
		width: Math.abs(a.to.x - a.from.x),
		height: Math.abs(a.to.y - a.from.y)
	} : null;
	return /* @__PURE__ */ j.createElement("div", {
		ref: i,
		onPointerDown: f,
		onPointerMove: p,
		onPointerUp: m,
		onPointerCancel: m,
		onPointerLeave: () => c(null),
		style: {
			position: "absolute",
			inset: 0,
			touchAction: "none"
		}
	}, h && h.width + h.height > 4 && /* @__PURE__ */ j.createElement("div", { style: {
		position: "absolute",
		...h,
		border: "1px dashed rgba(255,255,255,0.85)",
		boxShadow: "0 0 0 1px rgba(0,0,0,0.4)",
		pointerEvents: "none"
	} }), l && /* @__PURE__ */ j.createElement(M.develop.BrushCursor, {
		at: r.brushPreview ? "centre" : s,
		size: r.brushSize,
		feather: r.brushFeather
	}));
}
//#endregion
//#region src/DepthStrip.tsx
var yt = 64, bt = 40, xt = .005, St = 1e-4, Ct = .01, wt = ["Near edge", "Far edge"], Tt = (e) => Math.round(e * 1e4) / 1e4, Et = (e) => `${Math.round(100 * e)}%`;
function Dt({ histogram: e }) {
	let { tokens: t } = M.ui, n = Math.max(1e-6, ...e ?? [0]), r = e?.length ?? yt;
	return /* @__PURE__ */ j.createElement("div", { style: {
		position: "relative",
		height: bt
	} }, e?.map((e, i) => /* @__PURE__ */ j.createElement("div", {
		key: i,
		"data-depth-bin": "",
		style: {
			position: "absolute",
			bottom: 0,
			left: `${100 * i / r}%`,
			width: `${100 / r}%`,
			height: `${100 * e / n}%`,
			background: t.textMuted,
			opacity: .55
		}
	})));
}
function Ot(e) {
	let { MarkerStrip: t } = M.components, { histogram: n, band: r, onChange: i, onCommit: a } = e;
	return /* @__PURE__ */ j.createElement(t, {
		label: "Focal range",
		handleLabels: wt,
		values: [Tt(1 - r.near), Tt(1 - r.far)],
		min: 0,
		max: 1,
		step: St,
		keyStep: Ct,
		minGap: xt,
		span: [0, 1],
		spanJumps: !0,
		formatValue: Et,
		title: "The photo's depths, nearest on the left. The lit range stays sharp: drag its edges to widen or narrow it, drag it to move it, or click elsewhere to focus there. The arrow keys move it too.",
		backdrop: /* @__PURE__ */ j.createElement(Dt, { histogram: n }),
		onChange: ([e, t]) => i({
			near: Tt(1 - e),
			far: Tt(1 - t)
		}),
		onCommit: a
	});
}
//#endregion
//#region src/Panel.tsx
var X = "Lens Blur", kt = w.map((e, t) => ({
	value: String(t),
	label: ie[e].label
})), Z = {
	estimate: "Estimate how far away each part of the photo is. The first time, this downloads the depth model (Depth Anything V2 Small, about 27 MB) and keeps it.",
	simple: "Use a depth that runs from far at the top of the photo to near at the bottom, without the model. Refine it by painting.",
	amount: "How strongly what lies outside the focal range is blurred.",
	shape: "The shape out-of-focus highlights take.",
	boost: "Brightens the brightest highlights before they blur, so they bloom into bright discs.",
	focus: "Click the photo to focus at that depth, or drag over an area to keep all of it sharp.",
	nearer: "Paint over areas the depth estimate placed too far away.",
	further: "Paint over areas the depth estimate placed too near.",
	clear: "Remove all painted depth corrections.",
	showDepth: "Show the depth over the photo: warm is near, blue is far, the focal range is lit.",
	size: "The brush's size.",
	feather: "How softly the brush's edge fades.",
	strength: "How far one stroke moves the depth.",
	method: "How the depth was made: by the depth model, or the simple top-to-bottom depth."
};
function At(e, t) {
	let n = (String(t.step).split(".")[1] ?? "").length, r = Number((Math.round(e / t.step) * t.step).toFixed(n));
	return Math.min(t.max, Math.max(t.min, r));
}
var jt = () => N().setState({ brushPreview: !1 });
function Mt(e) {
	let [t, n] = j.useState(0);
	return j.useEffect(() => e?.onChange(() => n((e) => e + 1)), [e]), t;
}
function Nt() {
	let { Slider: e } = M.components, { Button: t, Field: n, ProgressBar: r, Row: i, Section: a, Select: o, Stack: s, Text: c, Toggle: l } = M.ui, u = M.develop.brush.defaults, d = M.develop.useParamScope(), f = d.getParams(), p = k(f), m = A(f), h = N()(), g = M.develop.useCanvasToolHeld() ? h.tool : "none", _ = he(), v = Mt(_), ee = j.useMemo(() => m ? _?.histogram(64) ?? null : null, [
		_,
		m,
		f[C.refine],
		v
	]);
	if (!_) return null;
	let te = B(f[C.refine]), y = (e, t) => d.setParams({ [C[e]]: t }), b = (e) => be(g === e ? "none" : e), x = fe(h.busy), ne = /* @__PURE__ */ j.createElement(j.Fragment, null, x && /* @__PURE__ */ j.createElement(s, { gap: 4 }, /* @__PURE__ */ j.createElement(c, { tone: "secondary" }, x), /* @__PURE__ */ j.createElement(r, { indeterminate: !0 })), h.error && /* @__PURE__ */ j.createElement(i, {
		gap: 6,
		align: "flex-start"
	}, /* @__PURE__ */ j.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ j.createElement(c, { tone: "secondary" }, h.error)), /* @__PURE__ */ j.createElement(t, {
		variant: "ghost",
		size: "sm",
		"aria-label": "Dismiss",
		onClick: () => N().setState({ error: null })
	}, "✕")));
	return m ? /* @__PURE__ */ j.createElement(s, {
		gap: 8,
		style: { padding: 12 }
	}, /* @__PURE__ */ j.createElement(s, { gap: 2 }, /* @__PURE__ */ j.createElement(e, {
		label: "Blur amount",
		title: Z.amount,
		value: At(p.amount, D.amount),
		min: D.amount.min,
		max: D.amount.max,
		step: D.amount.step,
		defaultValue: E.amount,
		onChange: (e) => y("amount", At(e, D.amount)),
		onCommit: () => d.commit(`${X}: Blur amount`)
	}), /* @__PURE__ */ j.createElement(n, { label: "Bokeh" }, /* @__PURE__ */ j.createElement(o, {
		ariaLabel: "Bokeh",
		title: `${Z.shape} ${ie[w[p.shape]].title}.`,
		value: String(p.shape),
		options: kt,
		onChange: (e) => {
			y("shape", Number(e)), d.commit(`${X}: Bokeh`);
		}
	})), /* @__PURE__ */ j.createElement(e, {
		label: "Boost",
		title: Z.boost,
		value: At(p.boost, D.boost),
		min: D.boost.min,
		max: D.boost.max,
		step: D.boost.step,
		defaultValue: E.boost,
		onChange: (e) => y("boost", At(e, D.boost)),
		onCommit: () => d.commit(`${X}: Boost`)
	})), /* @__PURE__ */ j.createElement(a, {
		title: "Focal range",
		right: /* @__PURE__ */ j.createElement(t, {
			variant: "ghost",
			size: "sm",
			active: g === "focus",
			title: Z.focus,
			onClick: () => b("focus")
		}, "Pick")
	}, /* @__PURE__ */ j.createElement(Ot, {
		histogram: ee,
		band: {
			near: p.near,
			far: p.far
		},
		onChange: (e) => d.setParams({
			[C.near]: e.near,
			[C.far]: e.far
		}),
		onCommit: () => d.commit(`${X}: Focal range`, { detail: oe(k(d.getParams())) })
	})), /* @__PURE__ */ j.createElement(a, {
		title: "Refine depth",
		right: te.length > 0 ? /* @__PURE__ */ j.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: Z.clear,
			onClick: () => void _.refine([], `${X}: Clear refinements`)
		}, "Clear") : null
	}, /* @__PURE__ */ j.createElement(s, { gap: 6 }, /* @__PURE__ */ j.createElement(i, { gap: 6 }, /* @__PURE__ */ j.createElement(t, {
		variant: "secondary",
		size: "sm",
		active: g === "nearer",
		title: Z.nearer,
		onClick: () => b("nearer")
	}, "Nearer"), /* @__PURE__ */ j.createElement(t, {
		variant: "secondary",
		size: "sm",
		active: g === "further",
		title: Z.further,
		onClick: () => b("further")
	}, "Further")), (g === "nearer" || g === "further") && /* @__PURE__ */ j.createElement(s, { gap: 2 }, /* @__PURE__ */ j.createElement(e, {
		label: "Size",
		title: Z.size,
		value: Math.round(h.brushSize * 100),
		min: 1,
		max: 50,
		step: 1,
		defaultValue: Math.round(u.size * 100),
		onChange: (e) => N().setState({
			brushSize: e / 100,
			brushPreview: !0
		}),
		onCommit: jt
	}), /* @__PURE__ */ j.createElement(e, {
		label: "Feather",
		title: Z.feather,
		value: Math.round(h.brushFeather * 100),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: Math.round(u.feather * 100),
		onChange: (e) => N().setState({
			brushFeather: e / 100,
			brushPreview: !0
		}),
		onCommit: jt
	}), /* @__PURE__ */ j.createElement(e, {
		label: "Opacity",
		title: Z.strength,
		value: Math.round(h.brushAmount * 100),
		min: 1,
		max: 100,
		step: 1,
		defaultValue: 50,
		onChange: (e) => N().setState({ brushAmount: e / 100 })
	})))), /* @__PURE__ */ j.createElement(i, {
		gap: 8,
		justify: "space-between"
	}, /* @__PURE__ */ j.createElement(l, {
		label: "Show depth",
		title: Z.showDepth,
		checked: h.showDepth,
		onChange: xe
	}), /* @__PURE__ */ j.createElement("div", { style: { minWidth: 110 } }, /* @__PURE__ */ j.createElement(o, {
		title: Z.method,
		ariaLabel: "Depth",
		value: m,
		disabled: !!h.busy,
		options: [{
			value: "model",
			label: "Estimated"
		}, {
			value: "simple",
			label: "Simple"
		}],
		onChange: (e) => void L(e === "simple" ? "simple" : "model")
	}))), ne) : /* @__PURE__ */ j.createElement(s, {
		gap: 8,
		style: { padding: 12 }
	}, /* @__PURE__ */ j.createElement(i, { gap: 6 }, /* @__PURE__ */ j.createElement(t, {
		variant: "primary",
		size: "sm",
		title: Z.estimate,
		disabled: !!h.busy,
		onClick: () => void L("model")
	}, "Estimate depth"), /* @__PURE__ */ j.createElement(t, {
		variant: "secondary",
		size: "sm",
		title: Z.simple,
		disabled: !!h.busy,
		onClick: () => void L("simple")
	}, "Simple depth")), ne);
}
//#endregion
//#region src/glsl.ts
var Q = (e) => {
	let t = e.toPrecision(9);
	return /[.e]/.test(t) ? t : `${t}.0`;
}, Pt = 4096, Ft = "precision highp int;\nivec2 lbFrame() { return ivec2(floor(1.0 / uTexel + 0.5)); }\nint lbHalf() { return lbFrame().y / 2; }\nivec2 lbSize(int l) {\n  ivec2 fr = ivec2(lbFrame().x, 2 * lbHalf());\n  int s = 1 << l;\n  return max((fr + s - 1) / s, ivec2(1));\n}\nivec2 lbOrigin(int l) {\n  if (l <= 1) return ivec2(0);\n  ivec2 o = ivec2(lbSize(1).x, 0);\n  for (int k = 2; k <= 8; k++) {\n    if (k >= l) break;\n    o.y += lbSize(k).y;\n  }\n  return o;\n}\nbool lbFits(int l) {\n  ivec2 e = lbOrigin(l) + lbSize(l);\n  return e.x <= lbFrame().x && e.y <= lbHalf();\n}\nbool lbPresent() { return texelFetch(depth, ivec2(0), 0).r > 0.25; }\nfloat lbDisparity(vec2 pc) { return clamp(2.0 * textureLod(depth, pc * uTexel, 0.0).r - 1.0, 0.0, 1.0); }\nvec4 lbMerge(vec4 a, vec4 b, vec4 c, vec4 d, bool fg) {\n  float lo = min(min(a.a, b.a), min(c.a, d.a));\n  float hi = max(max(a.a, b.a), max(c.a, d.a));\n  vec4 w = exp2(-abs(vec4(a.a, b.a, c.a, d.a) - (fg ? hi : lo)) * 40.0);\n  return (w.x * a + w.y * b + w.z * c + w.w * d) / (w.x + w.y + w.z + w.w);\n}\n", It = `
float lbBoostGain(vec2 centre, float boostV) {
  if (boostV <= 0.0) return 1.0;
  vec2 fr = vec2(lbFrame());
  float span = max(2.0, max(fr.x, fr.y) * ${Q(r)});
  ivec2 last = lbFrame() - 1;
  vec3 sum = vec3(0.0);
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec2 p = centre + (vec2(float(i), float(j)) - 1.5) * 0.25 * span;
      sum += fetchInput(clamp(ivec2(floor(p)), ivec2(0), last));
    }
  }
  vec3 m = sum / 16.0;
  float t = smoothstep(${Q(n)}, ${Q(1)}, max(m.r, max(m.g, m.b)));
  return 1.0 + ${Q(7)} * boostV / 100.0 * t;
}
`, Lt = `
float lbGainOf(float boostedMax, float boostV) {
  float c = ${Q(7)} * boostV / 100.0;
  if (c <= 0.0 || boostedMax <= ${Q(n)}) return 1.0;
  if (boostedMax >= ${Q(1)} * (1.0 + c)) return 1.0 + c;
  float lo = ${Q(n)};
  float hi = ${Q(1)};
  for (int i = 0; i < 12; i++) {
    float m = 0.5 * (lo + hi);
    if (m * (1.0 + c * smoothstep(${Q(n)}, ${Q(1)}, m)) < boostedMax) lo = m;
    else hi = m;
  }
  return boostedMax / (0.5 * (lo + hi));
}
// A tap as the base pass boosted it, with that boost kept by keep (0 to
// 1): the gain is read back from the tap's brightest channel, exactly for an
// even area, so a barely blurred bright sky isn't brightened.
vec4 lbKeepBoost(vec4 t, float keep, float boostV) {
  if (keep >= 1.0 || boostV <= 0.0) return t;
  float g = lbGainOf(max(t.r, max(t.g, t.b)), boostV);
  return vec4(t.rgb / mix(g, 1.0, keep), t.a);
}
float lbCoc(float d, float nearD, float farD, float radius) {
  if (d < farD) return radius * min(1.0, (farD - d) / ${Q(t)});
  if (d > nearD) return -radius * min(1.0, (d - nearD) / ${Q(t)});
  return 0.0;
}
int lbTop(float amountV) {
  int built = 1 + int(clamp(floor(amountV + 0.5), 0.0, ${Q(7)}));
  int top = 1;
  for (int l = 2; l <= 8; l++) {
    if (l > built || !lbFits(l)) break;
    top = l;
  }
  return top;
}
int lbLevel(float r, int top) {
  float spacing = r * ${Q(Math.sqrt(Math.PI / 16))};
  return clamp(int(floor(log2(max(spacing, 1.0)))), 1, top);
}
vec4 lbTap(vec2 pc, ivec2 origin, ivec2 size, float scale) {
  vec2 t = clamp(pc / scale - 0.5, vec2(0.0), vec2(size - 1));
  return readPrev4((vec2(origin) + t + 0.5) * uTexel);
}
float lbNoise(ivec2 q) {
  vec2 p = vec2(q % 4096);
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
vec2 lbVogel(int i, int n, float rot) {
  float r = sqrt((float(i) + 0.5) / float(n));
  float th = float(i) * 2.39996323 + rot;
  return r * vec2(cos(th), sin(th));
}
float lbEdge(float r) { return 1.0 - smoothstep(0.9, 1.0, r); }
vec2 lbCatEye(vec2 at, float aspect) {
  vec2 v = vec2((at.x - 0.5) * aspect, at.y - 0.5);
  float len = length(v);
  if (len < 1e-6) return vec2(0.0);
  float k = min(1.0, len / (0.5 * length(vec2(aspect, 1.0))));
  return v / len * k * ${Q(c)};
}
float lbLensShare(float d) {
  if (d >= 2.0) return 0.0;
  return (2.0 * acos(d * 0.5) - d * 0.5 * sqrt(4.0 - d * d)) / 3.14159265;
}
float lbShape(int shapeV, vec2 u, vec2 at, float aspect) {
  float r = length(u);
  if (r >= 1.0) return 0.0;
  if (shapeV == 1) return lbEdge(r) * (0.35 + 1.65 * smoothstep(0.5, 0.95, r)) * ${Q(m[1])};
  if (shapeV == 2) {
    if (r < 1e-4) return ${Q(m[2])};
    float seg = ${Q(2 * Math.PI / 5)};
    float th = atan(u.y, u.x) - ${Q(l)};
    float phi = th - seg * floor(th / seg) - seg * 0.5;
    float edge = cos(seg * 0.5) / cos(phi);
    float rr = edge + (1.0 - edge) * ${Q(u)};
    return (1.0 - smoothstep(0.9 * rr, rr, r)) * ${Q(m[2])};
  }
  if (shapeV == 3) return lbEdge(r) * smoothstep(0.45, 0.65, r) * ${Q(m[3])};
  if (shapeV == 4) {
    vec2 o = lbCatEye(at, aspect);
    float w = min(lbEdge(r), lbEdge(length(u - o))) * ${Q(m[4])};
    return w > 0.0 ? w / max(0.05, lbLensShare(length(o))) : 0.0;
  }
  return lbEdge(r) * ${Q(m[0])};
}
void lbBackTap(vec4 t, vec2 off, vec2 at, float cp, float dp, float nearD, float farD, float radius, int shapeV, float aspect, inout vec3 sum, inout float wsum) {
  float cq = lbCoc(t.a, nearD, farD, radius);
  if (cq < 0.0) return;
  if (cp < 0.0) {
    float hw = exp2(-40.0 * max(t.a - farD, 0.0));
    sum += hw * t.rgb;
    wsum += hw;
    return;
  }
  float rq = max(t.a < dp ? min(cq, cp) : cq, 1e-3);
  // A filtered read across a sharp subject's edge blends its colour and depth
  // into the tap; one nearer than the pixel counts for less the nearer it is.
  float w = lbShape(shapeV, off / rq, at, aspect) / max(rq * rq, 1.0) * exp2(-40.0 * max(t.a - dp, 0.0));
  sum += w * t.rgb;
  wsum += w;
}
void lbFrontTap(vec4 t, vec2 off, vec2 at, float area, float nearD, float farD, float radius, int shapeV, float aspect, inout vec3 sum, inout float cover) {
  float cq = lbCoc(t.a, nearD, farD, radius);
  if (cq >= 0.0) return;
  float rq = -cq;
  float w = lbShape(shapeV, off / rq, at, aspect) * area / max(rq * rq, 0.25);
  sum += w * t.rgb;
  cover += w;
}
`, Rt = "\nivec2 q = ivec2(gl_FragCoord.xy);\nint hh = lbHalf();\nbool fg = q.y >= hh;\nivec2 a = ivec2(q.x, fg ? q.y - hh : q.y);\nivec2 s1 = lbSize(1);\nc = vec4(0.0);\nif (q.y < 2 * hh && a.x < s1.x && a.y < s1.y) {\n  ivec2 fr = lbFrame() - 1;\n  ivec2 p0 = min(2 * a, fr);\n  ivec2 p1 = min(2 * a + ivec2(1, 0), fr);\n  ivec2 p2 = min(2 * a + ivec2(0, 1), fr);\n  ivec2 p3 = min(2 * a + ivec2(1, 1), fr);\n  float g = lbBoostGain(vec2(2 * a) + 1.0, boost);\n  c = lbMerge(\n    vec4(g * fetchInput(p0), lbDisparity(vec2(p0) + 0.5)),\n    vec4(g * fetchInput(p1), lbDisparity(vec2(p1) + 0.5)),\n    vec4(g * fetchInput(p2), lbDisparity(vec2(p2) + 0.5)),\n    vec4(g * fetchInput(p3), lbDisparity(vec2(p3) + 0.5)),\n    fg);\n}\n", zt = "\nivec2 q = ivec2(gl_FragCoord.xy);\nint hh = lbHalf();\nint l = uPassIndex + 2;\nbool fg = q.y >= hh;\nivec2 a = ivec2(q.x, fg ? q.y - hh : q.y);\nivec2 o = lbOrigin(l);\nif (q.y < 2 * hh && lbFits(l) && all(greaterThanEqual(a, o)) && all(lessThan(a, o + lbSize(l)))) {\n  ivec2 k = 2 * (a - o);\n  ivec2 po = lbOrigin(l - 1) + ivec2(0, fg ? hh : 0);\n  ivec2 last = lbSize(l - 1) - 1;\n  c = lbMerge(\n    fetchPrev4(po + min(k, last)),\n    fetchPrev4(po + min(k + ivec2(1, 0), last)),\n    fetchPrev4(po + min(k + ivec2(0, 1), last)),\n    fetchPrev4(po + min(k + ivec2(1, 1), last)),\n    fg);\n}\n", Bt = `
ivec2 q = ivec2(gl_FragCoord.xy);
vec3 sharp = fetchInput(q);
c = vec4(sharp, 0.0);
if (lbPresent()) {
  vec2 fr = vec2(lbFrame());
  float aspect = fr.x / fr.y;
  float radius = amount / 100.0 * ${Q(e)} * max(fr.x, fr.y);
  int top = lbTop(amount);
  vec2 pc = vec2(q) + 0.5;
  float dp = lbDisparity(pc);
  float cp = lbCoc(dp, near, far, radius);
  float rot = lbNoise(q) * 6.28318531;
  int hh = lbHalf();

  // Where blurring begins is a share of the frame, not a pixel count: a
  // circle under a pixel in Develop's preview is over one in a full-size
  // export, and the two must blend (and boost) the same.
  float toRef = ${Q(Pt)} / max(fr.x, fr.y);
  float rb = abs(cp);
  vec3 back = sharp;
  float wBack = 0.0;
  if (rb * toRef >= 0.5) {
    vec3 sum = vec3(0.0);
    float wsum = 0.0;
    float keep = smoothstep(${Q(i[0])}, ${Q(i[1])}, rb * toRef);
    int l = lbLevel(rb, top);
    ivec2 o = lbOrigin(l);
    ivec2 s = lbSize(l);
    float sc = exp2(float(l));
    for (int i = 0; i < 16; i++) {
      vec2 off = rb * lbVogel(i, 16, rot);
      vec2 pq = pc - off;
      lbBackTap(lbKeepBoost(lbTap(pq, o, s, sc), keep, boost), off, pq / fr, cp, dp, near, far, radius, shape, aspect, sum, wsum);
    }
    if (wsum > 1e-6) back = sum / wsum;
    wBack = smoothstep(0.5, 1.5, rb * toRef);
  }

  float rf = max(-cp, 0.0);
  {
    // The nearest depth within the full radius, from the four foreground
    // texels around the pixel at the level whose texels are at least that
    // wide: a soft maximum under their bilinear weights, so it changes
    // smoothly from pixel to pixel instead of from tile to tile (a search
    // radius that jumps at tile edges left seams in the blur).
    int ln = clamp(int(ceil(log2(max(radius, 2.0)))), 1, top);
    ivec2 on = lbOrigin(ln) + ivec2(0, hh);
    ivec2 last = lbSize(ln) - 1;
    vec2 t = pc / exp2(float(ln)) - 0.5;
    ivec2 k = ivec2(floor(t));
    vec2 fk = t - floor(t);
    vec4 dk = vec4(
      fetchPrev4(on + clamp(k, ivec2(0), last)).a, fetchPrev4(on + clamp(k + ivec2(1, 0), ivec2(0), last)).a,
      fetchPrev4(on + clamp(k + ivec2(0, 1), ivec2(0), last)).a, fetchPrev4(on + clamp(k + ivec2(1, 1), ivec2(0), last)).a);
    vec4 wk = vec4((1.0 - fk.x) * (1.0 - fk.y), fk.x * (1.0 - fk.y), (1.0 - fk.x) * fk.y, fk.x * fk.y) * exp2(12.0 * (dk - max(max(dk.x, dk.y), max(dk.z, dk.w))));
    float dn = dot(wk, dk) / max(wk.x + wk.y + wk.z + wk.w, 1e-6);
    rf = max(rf, -lbCoc(max(dn, dp), near, far, radius));
  }
  vec3 front = sharp;
  float aFront = 0.0;
  if (rf * toRef >= 0.5) {
    vec3 sum = vec3(0.0);
    float cover = 0.0;
    float keep = smoothstep(${Q(i[0])}, ${Q(i[1])}, rf * toRef);
    int l = max(1, lbLevel(radius, top) - 2);
    ivec2 o = lbOrigin(l) + ivec2(0, hh);
    ivec2 s = lbSize(l);
    float sc = exp2(float(l));
    float area = rf * rf / ${Q(16)};
    for (int i = 0; i < 16; i++) {
      vec2 off = rf * lbVogel(i, 16, rot);
      vec2 pq = pc - off;
      lbFrontTap(lbKeepBoost(lbTap(pq, o, s, sc), keep, boost), off, pq / fr, area, near, far, radius, shape, aspect, sum, cover);
    }
    if (cover > 1e-6) front = sum / cover;
    aFront = clamp(cover, 0.0, 1.0);
  }

  float take = 1.0 - (1.0 - wBack) * (1.0 - aFront);
  vec3 blurred = take > 1e-5 ? (back * wBack * (1.0 - aFront) + front * aFront) / take : sharp;
  c = vec4(blurred, take);
}
`, Vt = [
	{
		name: "base",
		glsl: Rt,
		helpers: Ft + It
	},
	{
		name: "levels",
		glsl: zt,
		helpers: Ft
	},
	{
		name: "gather",
		glsl: Bt,
		helpers: Ft + Lt
	},
	{
		name: "smooth",
		glsl: "\nivec2 q = ivec2(gl_FragCoord.xy);\nif (c.a > 0.0) {\n  ivec2 last = lbFrame() - 1;\n  vec3 sum = vec3(0.0);\n  float cover = 0.0;\n  float wsum = 0.0;\n  for (int j = -1; j <= 1; j++) {\n    for (int i = -1; i <= 1; i++) {\n      vec4 n = fetchPrev4(clamp(q + 2 * ivec2(i, j), ivec2(0), last));\n      float w = (i == 0 && j == 0 ? 4.0 : i == 0 || j == 0 ? 2.0 : 1.0) * exp2(-8.0 * abs(n.a - c.a));\n      sum += w * n.a * n.rgb;\n      cover += w * n.a;\n      wsum += w;\n    }\n  }\n  c = vec4(sum / max(cover, 1e-6), cover / wsum);\n}\n",
		helpers: Ft
	}
], Ht = "\nvec3 lbDepthColour(float d, float nearD, float farD) {\n  vec3 tint = mix(vec3(0.02, 0.1, 0.55), vec3(0.9, 0.35, 0.06), d);\n  return d >= farD && d <= nearD ? mix(tint, vec3(1.0), 0.55) : tint;\n}\n", Ut = "\nfloat lbRaw = texture(depth, srcUv).r;\nbool lbOk = texelFetch(depth, ivec2(0), 0).r > 0.25 && lbRaw > 0.25;\nif (view > 0.5 && lbOk) {\n  lin = lbDepthColour(clamp(2.0 * lbRaw - 1.0, 0.0, 1.0), near, far);\n} else if (amount >= 0.5 && lbOk) {\n  lin = mix(lin, stageResult4.rgb, clamp(stageResult4.a, 0.0, 1.0));\n}\n", Wt = {
	amount: {
		key: "amount",
		glslType: "float",
		default: E.amount,
		range: D.amount,
		label: "Blur amount"
	},
	near: {
		key: "near",
		glslType: "float",
		default: E.near,
		range: {
			min: 0,
			max: 1
		},
		label: "Focal range near",
		display: T
	},
	far: {
		key: "far",
		glslType: "float",
		default: E.far,
		range: {
			min: 0,
			max: 1
		},
		label: "Focal range far",
		display: T
	},
	shape: {
		key: "shape",
		glslType: "int",
		default: E.shape,
		range: {
			min: 0,
			max: w.length - 1,
			step: 1
		},
		label: "Bokeh",
		display: { options: w.map((e) => ie[e].label) }
	},
	boost: {
		key: "boost",
		glslType: "float",
		default: E.boost,
		range: D.boost,
		label: "Boost"
	},
	view: {
		key: "view",
		glslType: "float",
		default: 0
	}
}, Gt = (...e) => e.map((e) => Wt[e]);
function Kt() {
	let [e, t, n, r] = Vt;
	return {
		id: b,
		name: "Lens Blur",
		phase: "scene-linear",
		priority: 30,
		reads: "current",
		space: {
			encoding: "linear",
			primaries: "rec709"
		},
		glsl: Ut,
		helpers: Ht,
		uniforms: Object.values(Wt),
		textures: [{
			key: x,
			kind: "dynamic",
			perPhoto: !0
		}],
		passes: [
			{
				channels: 4,
				glsl: e.glsl,
				helpers: e.helpers,
				iterations: {
					key: "amount",
					max: 1
				},
				uniforms: Gt("boost")
			},
			{
				channels: 4,
				glsl: t.glsl,
				helpers: t.helpers,
				iterations: {
					key: "amount",
					max: 7
				},
				keep: !0
			},
			{
				channels: 4,
				glsl: n.glsl,
				helpers: n.helpers,
				iterations: {
					key: "amount",
					max: 1
				},
				uniforms: Gt("amount", "near", "far", "shape", "boost")
			},
			{
				channels: 4,
				glsl: r.glsl,
				helpers: r.helpers,
				iterations: {
					key: "amount",
					max: 1
				}
			}
		],
		dormantWhen: {
			amount: 0,
			view: 0
		},
		presetScope: "per-image"
	};
}
//#endregion
//#region src/index.tsx
var qt = `${y}.panel`, $ = null, Jt = [];
function Yt(e) {
	let t = new OffscreenCanvas(e.width, e.height), n = t.getContext("2d");
	return n ? (n.drawImage(e, 0, 0), e.close(), {
		data: n.getImageData(0, 0, t.width, t.height).data,
		width: t.width,
		height: t.height
	}) : null;
}
function Xt(e) {
	let t = () => e.stores.useDevelopStore.getState();
	return {
		photo: (t) => e.stores.useCatalogStore.getState().photos.find((e) => e.id === t),
		openPhotoId: () => t().photoId,
		openBag: () => t().paramBag,
		setBag: (e) => t().setDynParams(e),
		commit: (e, n) => t().commitEdit(e, n ? { detail: n } : void 0),
		sourcePixels: () => e.develop.sourcePixels(),
		renderPixels: async (t) => {
			let n = await e.develop.renderPhotoFrame(t, e.develop.normalizeParams({}));
			return n ? Yt(n) : null;
		},
		savedBag: async (t) => {
			let n = await e.catalog.getEditState(t);
			return n ? n.stack[n.currentIndex]?.paramBag ?? {} : null;
		},
		photoData: (t, n) => e.develop.getPhotoData(t, n),
		putOpenPhotoData: (t, n) => e.develop.putPhotoData(t, n),
		setTexture: (t, n) => e.setStageTexture(b, x, n, t),
		network: e.network
	};
}
function Zt() {
	let e = M.stores.useDevelopStore.getState();
	e.setDynParams(Object.fromEntries(Object.values(C).map((e) => [e, void 0]))), e.commitEdit("Lens Blur reset", { detail: "All settings" });
}
function Qt(e) {
	se(e), $?.dispose(), $ = new ot(Xt(e), _t()), pe($, vt), e.registerProcessingStage(Kt()), e.setStageTextureProvider(b, x, $.provide), e.registerPanel({
		id: qt,
		title: "Lens Blur",
		component: Nt,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 280
		},
		modules: ["develop"],
		onReset: Zt
	}), e.develop.registerMaskComponentKind(mt($)), _e().catch(() => void 0);
	for (let e of Jt) e();
	let t = $, n = () => void t.syncOpen(), r = (e, t) => e.photoId !== t.photoId || e.paramBag[C.method] !== t.paramBag[C.method] || e.paramBag[C.refine] !== t.paramBag[C.refine];
	Jt = [
		e.stores.useDevelopStore.subscribe((e, t) => r(e, t) && n()),
		e.develop.onSourcePixels(n),
		e.events.onBroadcast((t) => {
			let n = t.type === "edit-update" ? t.payload.photoId : null;
			n && n !== e.stores.useDevelopStore.getState().photoId && e.dropStageTextureVariants(b, x, n);
		}),
		t.onError((e) => N().setState({ error: e })),
		t.onChange(() => N().setState({ error: null })),
		t.onChange(() => e.develop.refreshMaskCoverage(st))
	], n();
}
function $t() {
	for (let e of Jt) e();
	Jt = [], be("none"), xe(!1), $?.dispose(), $ = null, M?.develop.unregisterMaskComponentKind(st), me(), de();
}
//#endregion
export { qt as PANEL_ID, Qt as activate, $t as deactivate, Xt as hostFor };

//# sourceMappingURL=index.js.map