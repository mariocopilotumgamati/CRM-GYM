"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { Camera, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accessAction } from "@/app/(workspace)/acceso/actions";
import type { AccessResult } from "@/lib/access";
import { membershipLabels } from "@/lib/membership-rules";

type Candidate = { code: string; name: string };
/** Teléfono o tableta táctil: la cámara es el modo principal; en computadora, el lector USB. */
const touchQuery = "(pointer: coarse) and (max-width: 900px)";
const subscribeTouch = (notify: () => void) => {
  const media = window.matchMedia(touchQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const isTouch = () => window.matchMedia(touchQuery).matches;
export function AccessConsole({ admin, candidates }: { admin: boolean; candidates: Candidate[] }) {
  const [value, setValue] = useState("");
  const [source, setSource] = useState<"QR" | "CARD" | "MANUAL">("QR");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<AccessResult>();
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const mobile = useSyncExternalStore(subscribeTouch, isTouch, () => false);
  const input = useRef<HTMLInputElement>(null);
  const resultBox = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const generation = useRef(0);
  const busy = useRef(false);
  const retry = useRef<{ signature: string; key: string } | null>(null);

  function stopCamera() {
    generation.current++;
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera(false);
    setStartingCamera(false);
  }
  // En computadora el campo queda enfocado para el lector USB; en el teléfono no, para no abrir el teclado.
  useEffect(() => {
    if (!mobile) input.current?.focus();
  }, [mobile]);
  useEffect(() => {
    if (mobile && result) resultBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [mobile, result]);
  useEffect(
    () => () => {
      generation.current++;
      cancelAnimationFrame(frame.current);
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function scan(scanValue = value, scanSource = source, override = false) {
    if (busy.current) return;
    busy.current = true;
    stopCamera();
    setPending(true);
    setError("");
    setResult(undefined);
    const signature = JSON.stringify([scanValue, scanSource, override, override ? reason : ""]);
    if (retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
    try {
      const response = await accessAction({
        value: scanValue,
        source: scanSource,
        override,
        reason: override ? reason : "",
        requestKey: retry.current.key,
      });
      setResult(response.result);
      setError(response.error ?? "");
      if (response.result) retry.current = null;
    } catch {
      setError("No se pudo confirmar la operación. Reintenta para comprobar si se guardó.");
    } finally {
      busy.current = false;
      setPending(false);
      if (scanSource === "CARD") setValue("");
      if (!mobile) input.current?.focus();
    }
  }

  async function startCamera() {
    stopCamera();
    const run = generation.current;
    setStartingCamera(true);
    setError("");
    setResult(undefined);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("CAMERA_UNAVAILABLE");
      const { default: decode } = await import("jsqr");
      if (generation.current !== run) return;
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 } },
        audio: false,
      });
      if (generation.current !== run) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      if (!video.current) {
        stopCamera();
        return;
      }
      video.current.srcObject = media;
      await video.current.play();
      if (generation.current !== run) return;
      setCamera(true);
      setStartingCamera(false);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("CANVAS_UNAVAILABLE");
      let last = 0;
      const read = (time: number) => {
        if (generation.current !== run || !video.current) return;
        if (time - last > 250 && video.current.readyState >= 2) {
          last = time;
          canvas.width = Math.min(640, video.current.videoWidth);
          canvas.height = Math.round((video.current.videoHeight * canvas.width) / video.current.videoWidth);
          if (canvas.width && canvas.height) {
            context.drawImage(video.current, 0, 0, canvas.width, canvas.height);
            const code = decode(
              context.getImageData(0, 0, canvas.width, canvas.height).data,
              canvas.width,
              canvas.height,
              { inversionAttempts: "dontInvert" },
            );
            if (code) {
              stopCamera();
              setValue(code.data);
              setSource("QR");
              void scan(code.data, "QR");
              return;
            }
          }
        }
        frame.current = requestAnimationFrame(read);
      };
      frame.current = requestAnimationFrame(read);
    } catch {
      if (generation.current === run) {
        stopCamera();
        setError(
          "No se pudo abrir la cámara. Revisa el permiso del navegador y la conexión del dispositivo; puedes usar lector USB o búsqueda manual.",
        );
      }
    }
  }

  return (
    <div className="access-grid">
      <section className={`card record-card ${mobile ? "access-mobile" : ""}`}>
        <h2>Registrar ingreso</h2>
        {mobile && (
          <>
            <p className="record-help">Apunta la cámara al código QR del socio. Se registra solo al leerlo.</p>
            <Button
              type="button"
              className="scan-main"
              disabled={pending || startingCamera || camera}
              onClick={() => void startCamera()}
            >
              <Camera size={22} aria-hidden="true" />
              {startingCamera ? "Abriendo cámara…" : "Escanear QR con la cámara"}
            </Button>
            {(camera || startingCamera) && (
              <Button variant="outline" type="button" className="scan-stop" onClick={stopCamera}>
                Detener cámara
              </Button>
            )}
          </>
        )}
        {!mobile && (
          <p className="record-help">
            Con lector USB, enfoca el campo y escanea. El lector debe enviar Enter al terminar.
          </p>
        )}
        <details className="access-other" open={!mobile}>
          {mobile && <summary>Usar tarjeta, código escrito o búsqueda</summary>}
          <form
            className="record-form"
            onSubmit={(event) => {
              event.preventDefault();
              void scan();
            }}
          >
            <label className="form-field">
              Modo de lectura
              <select
                className="input"
                value={source}
                disabled={pending}
                onChange={(event) => {
                  stopCamera();
                  setSource(event.target.value as "QR" | "CARD" | "MANUAL");
                  setValue("");
                  setResult(undefined);
                }}
              >
                <option value="QR">QR / lector USB</option>
                <option value="CARD">Tarjeta / lector USB</option>
                <option value="MANUAL">Código de cliente</option>
              </select>
            </label>
            <label className="form-field">
              {source === "QR" ? "Contenido del QR" : source === "CARD" ? "Código de tarjeta" : "Código de cliente"}
              <input
                ref={input}
                className="input"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  setResult(undefined);
                }}
                maxLength={80}
                required
                disabled={pending}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <Button disabled={pending || camera || startingCamera} type="submit">
              <ScanLine size={18} />
              {pending ? "Verificando…" : "Verificar y registrar"}
            </Button>
          </form>
          {!mobile && (
            <div className="qr-actions">
              <Button
                variant="outline"
                type="button"
                disabled={pending || startingCamera || camera}
                onClick={() => void startCamera()}
              >
                <Camera size={18} />
                Abrir cámara
              </Button>
              {(camera || startingCamera) && (
                <Button variant="outline" onClick={stopCamera}>
                  Detener cámara
                </Button>
              )}
            </div>
          )}
        </details>
        <video
          ref={video}
          muted
          playsInline
          className="camera-preview"
          hidden={!camera && !startingCamera}
          aria-label="Vista de cámara para QR"
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {candidates.length > 0 && (
          <div>
            <h3>Resultados de búsqueda</h3>
            {candidates.map((candidate) => (
              <button
                key={candidate.code}
                className="candidate-row"
                disabled={pending}
                onClick={() => {
                  stopCamera();
                  setValue(candidate.code);
                  setSource("MANUAL");
                  setResult(undefined);
                  setError("");
                  input.current?.focus();
                }}
              >
                {candidate.name}
                <small>{candidate.code}</small>
              </button>
            ))}
          </div>
        )}
      </section>
      <section
        ref={resultBox}
        className={`card record-card access-result ${result ? (result.allowed ? "access-ok" : "access-denied") : ""}`}
        aria-live="polite"
      >
        <h2>
          {result
            ? result.allowed
              ? result.duplicate
                ? "Visita ya registrada"
                : "Ingreso registrado"
              : "Acceso no autorizado"
            : "Listo para recibir clientes"}
        </h2>
        {result ? (
          <>
            <div className="access-hero">
              {result.customer.hasPhoto ? (
                <Image unoptimized src={`/api/customers/${result.customer.id}/photo`} width={96} height={96} alt="" />
              ) : (
                <span className="access-avatar" aria-hidden="true">
                  {result.customer.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div>
                <h3>{result.customer.name}</h3>
                <p>{result.customer.code}</p>
              </div>
              {result.membership?.status === "ACTIVE" && (
                <p className="access-days">
                  <b>{result.membership.daysRemaining}</b>
                  <span>{result.membership.daysRemaining === 1 ? "día" : "días"}</span>
                </p>
              )}
            </div>
            <p className="record-help">{result.message}</p>
            {mobile && (
              <Button type="button" variant="outline" className="scan-main" onClick={() => void startCamera()}>
                <Camera size={20} aria-hidden="true" />
                Escanear siguiente
              </Button>
            )}
            {!result.allowed && (
              <Button asChild className="access-renew">
                <Link href={`/clientes/nuevo?customer=${result.customer.id}`}>Renovar y cobrar</Link>
              </Button>
            )}
            <dl className="settings-details">
              <div>
                <dt>Membresía</dt>
                <dd>{result.membership ? membershipLabels[result.membership.status] : "Sin membresía"}</dd>
              </div>
              {result.membership && (
                <>
                  <div>
                    <dt>Inicio</dt>
                    <dd>{result.membership.startDate}</dd>
                  </div>
                  <div>
                    <dt>Vencimiento (inclusive)</dt>
                    <dd>{result.membership.endDate}</dd>
                  </div>
                  <div>
                    <dt>Días restantes</dt>
                    <dd>{result.membership.daysRemaining}</dd>
                  </div>
                </>
              )}
              {result.recordedAt && (
                <div>
                  <dt>Visita registrada</dt>
                  <dd>{new Date(result.recordedAt).toLocaleString("es-GT", { timeZone: "America/Guatemala" })}</dd>
                </div>
              )}
            </dl>
            <Link className="record-link" href={`/clientes/${result.customer.id}`}>
              Abrir perfil
            </Link>
            {admin && !result.allowed && (
              <form
                className="record-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void scan(value, source, true);
                }}
              >
                <p className="record-help">
                  Excepción administrativa: autoriza una visita sin activar ni modificar la membresía.
                </p>
                <label className="form-field">
                  Motivo de excepción
                  <textarea
                    className="input"
                    required
                    minLength={10}
                    maxLength={500}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
                <Button disabled={pending}>Autorizar excepción y registrar</Button>
              </form>
            )}
          </>
        ) : (
          <p className="record-help">
            Escanea una credencial o selecciona un cliente. Solo se confirmará el ingreso cuando la visita esté
            guardada.
          </p>
        )}
      </section>
    </div>
  );
}
