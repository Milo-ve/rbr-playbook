import { describe, expect, it, vi } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";
import { formPage } from "../paginas";

describe("fallos de compresión en el teléfono", () => {
  it("conserva el texto y permite reintentar sin subir el original si no puede comprimir con audio", async () => {
    const errores: Error[] = [];
    const consola = new VirtualConsole();
    consola.on("jsdomError", e => errores.push(e));
    const subir = vi.fn();
    const dom = new JSDOM(formPage(), {
      url: "https://muro.test/", runScripts: "dangerously", virtualConsole: consola,
      beforeParse(window) {
        window.URL.createObjectURL = () => "blob:prueba";
        window.URL.revokeObjectURL = () => {};
        window.fetch = subir;
        window.XMLHttpRequest.prototype.send = subir;
        Object.defineProperty(window, "MediaRecorder", { value: { isTypeSupported: () => true } });
      },
    });
    try {
      const { document, Event } = dom.window;
      const input = document.getElementById("archivo") as HTMLInputElement;
      const video = new dom.window.File(["video de prueba"], "video.mov", { type: "video/quicktime" });
      Object.defineProperty(video, "size", { value: 20 * 1024 ** 2 });
      Object.defineProperty(input, "files", { value: [video] });
      input.dispatchEvent(new Event("change"));
      (document.getElementById("texto") as HTMLTextAreaElement).value = "Mi proyecto sigue aquí";
      (document.getElementById("permiso") as HTMLInputElement).checked = true;
      document.getElementById("aporte")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(errores.map(e => e.message)).toEqual([]);
      expect(document.getElementById("error")!.textContent).toContain("No pudimos aligerar");
      expect((document.getElementById("texto") as HTMLTextAreaElement).value).toBe("Mi proyecto sigue aquí");
      expect((document.getElementById("enviar") as HTMLButtonElement).disabled).toBe(false);
      expect(subir).not.toHaveBeenCalled();
      expect(errores).toEqual([]);
    } finally { dom.window.close(); }
  });
});
