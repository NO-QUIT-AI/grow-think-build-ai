// @ts-nocheck -- Bun test runner.
import { describe, expect, test } from "bun:test";
import { parseVoiceCommand } from "./voice-command";

describe("Bol Kar Kaam Karo parser", () => {
  test("invoice with customer and amount (the demo sentence)", () => {
    const r = parseVoiceCommand("Meri dukan ka invoice banao, Ahmed ko 500 ka samaan");
    expect(r.tool).toBe("invoice");
    expect(r.prefill?.customerName).toBe("Ahmed");
    expect(r.prefill?.amount).toBe("500");
    expect(r.prefill?.itemName).toBe("Samaan");
  });

  test("invoice with named shop", () => {
    const r = parseVoiceCommand("Dukan ka naam Al Noor Mart, invoice banao 1200 dirham ka");
    expect(r.tool).toBe("invoice");
    expect(r.prefill?.businessName).toBe("Al Noor Mart");
    expect(r.prefill?.amount).toBe("1200");
  });

  test("whatsapp order with phone and priced item", () => {
    const r = parseVoiceCommand("WhatsApp order link banao, chai 50 ka, number 0501234567");
    expect(r.tool).toBe("whatsapp-order");
    expect(r.prefill?.phone).toBe("0501234567");
    expect(r.prefill?.amount).toBe("50");
    expect(r.prefill?.itemName).toBe("Chai");
  });

  test("logo for a named shop", () => {
    expect(parseVoiceCommand("Al Noor Mart ka logo banao").prefill?.businessName).toBe(
      "Al Noor Mart",
    );
    expect(parseVoiceCommand("Logo banao, dukan ka naam City Salon").tool).toBe("logo");
  });

  test("cv with name and role", () => {
    const r = parseVoiceCommand("Mera naam Imran Jamil hai, main driver hun, CV banao");
    expect(r.tool).toBe("cv");
    expect(r.prefill?.personName).toBe("Imran Jamil");
    expect(r.prefill?.role).toBe("Driver");
  });

  test("urdu script keywords route too", () => {
    expect(parseVoiceCommand("انوائس بناؤ احمد کو 500 کا سامان").tool).toBe("invoice");
    expect(parseVoiceCommand("لوگو بناؤ").tool).toBe("logo");
  });

  test("unknown or empty speech opens nothing", () => {
    expect(parseVoiceCommand("aaj mausam kaisa hai").tool).toBeNull();
    expect(parseVoiceCommand("").tool).toBeNull();
    expect(parseVoiceCommand("hi").tool).toBeNull();
  });

  test("an amount alone never becomes a phone number", () => {
    const r = parseVoiceCommand("invoice banao 500 ka");
    expect(r.prefill?.phone).toBeUndefined();
    expect(r.prefill?.amount).toBe("500");
  });
});
