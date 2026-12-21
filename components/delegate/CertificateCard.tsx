"use client";

import { useEffect, useRef, useState } from "react";
import { daisFocus, daisType } from "@/components/dais/styles";
import { Download } from "@/components/icons/Download";
import { FileText } from "@/components/icons/FileText";
import type { CertificateState } from "@/lib/delegate/certificate";
import { cn } from "@/lib/utils";

/** The artwork's pixels, and where the name goes: centred, just above the rule at y 906. */
const WIDTH = 2000;
const HEIGHT = 1414;
const NAME = { x: 1000, baseline: 868, maxWidth: 1600, size: 112, minSize: 44, color: "#dfe6b4" };

async function drawCertificate(canvas: HTMLCanvasElement, name: string): Promise<void> {
  const image = new Image();
  image.src = "/delegate/certificate/artwork";
  await image.decode();

  // Josefin Sans, the MERITMUN heading face, under the name next/font gives it.
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-josefin")
    .trim();
  const text = name.toUpperCase();
  const font = (size: number) => `700 ${size}px ${family || "sans-serif"}`;
  await document.fonts.load(font(NAME.size), text);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = NAME.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Long names step down in size; past the smallest, fillText squeezes them.
  let size = NAME.size;
  ctx.font = font(size);
  while (size > NAME.minSize && ctx.measureText(text).width > NAME.maxWidth) {
    size -= 2;
    ctx.font = font(size);
  }
  ctx.fillText(text, NAME.x, NAME.baseline, NAME.maxWidth);
}

/** An A4 landscape PDF of the drawn certificate. */
async function toPdf(canvas: HTMLCanvasElement, name: string): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.95),
  );
  if (!jpeg) throw new Error("Could not encode");
  const pdf = await PDFDocument.create();
  pdf.setTitle(`MERITMUN III Certificate of Participation: ${name}`);
  const page = pdf.addPage([841.89, 595.28]);
  page.drawImage(await pdf.embedJpg(await jpeg.arrayBuffer()), {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}

type CertificateCardProps = { name: string; state: CertificateState };

export function CertificateCard({ name, state }: CertificateCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"drawing" | "ready" | "saving" | "failed">("drawing");
  const { ready } = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!ready || !canvas) return;
    let current = true;
    drawCertificate(canvas, name).then(
      () => current && setStatus("ready"),
      (error) => {
        console.warn("[meritmun/delegate] certificate", error);
        if (current) setStatus("failed");
      },
    );
    return () => {
      current = false;
    };
  }, [ready, name]);

  async function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStatus("saving");
    try {
      const url = URL.createObjectURL(await toPdf(canvas, name));
      const link = document.createElement("a");
      link.href = url;
      link.download = `MERITMUN III Certificate - ${name.replace(/[\\/:*?"<>|]/g, "")}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus("ready");
    } catch (error) {
      console.warn("[meritmun/delegate] certificate PDF", error);
      setStatus("failed");
    }
  }

  return (
    <section
      aria-labelledby="certificate-heading"
      className="flex flex-col rounded-xl border border-(--dais-outline-variant) bg-(--dais-card) p-5 md:px-8 md:py-6"
    >
      <h2 id="certificate-heading" className={daisType.headlineMd}>
        Your e-certificate
      </h2>

      {state.ready ? (
        <>
          <div className="mt-5 lg:relative lg:min-h-60 lg:flex-1">
            <canvas
              ref={canvasRef}
              width={WIDTH}
              height={HEIGHT}
              role="img"
              aria-label={`Certificate of Participation presented to ${name}`}
              className="block h-auto w-full max-lg:rounded-lg lg:absolute lg:inset-0 lg:h-full lg:object-contain"
            />
          </div>
          {status === "failed" && (
            <p role="alert" className={cn(daisType.bodyMd, "mt-4 text-(--dais-error)")}>
              The certificate could not be prepared. Refresh the page, then try again.
            </p>
          )}
          <button
            type="button"
            onClick={download}
            disabled={status !== "ready"}
            className={cn(
              daisType.labelLg,
              daisFocus,
              "mt-5 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-(--dais-primary) px-6 text-(--dais-on-primary) transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-60",
            )}
          >
            <Download className="size-[18px]" />
            {status === "saving" ? "Preparing PDF…" : "Download PDF"}
          </button>
        </>
      ) : (
        <div className="mt-5 flex items-start gap-4 rounded-lg bg-(--dais-surface-container) p-5">
          <FileText className="size-6 shrink-0 text-(--dais-on-surface-variant)" />
          <p className={cn(daisType.bodyMd, "text-pretty")}>{state.reason}</p>
        </div>
      )}
    </section>
  );
}
