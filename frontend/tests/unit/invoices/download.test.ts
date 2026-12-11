import { afterEach, describe, expect, it, vi } from "vitest";
import { saveWorkbook, workbookBlob } from "@/features/invoices/download";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("workbookBlob", () => {
  it("turns the service's base64 back into the workbook's bytes", async () => {
    const blob = workbookBlob(btoa("PK\x03\x04"));
    expect([blob.size, blob.type]).toEqual([4, XLSX]);
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0x50, 0x4b, 3, 4]);
  });
});

describe("saveWorkbook", () => {
  it("downloads the file under its name and then lets go of it", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:workbook");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });

    saveWorkbook({ filename: "dotwell-invoices-2026-12-12.xlsx", base64: btoa("PK\x03\x04") });

    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe("dotwell-invoices-2026-12-12.xlsx");
    expect(clicked[0].href).toBe("blob:workbook");
    expect(document.querySelectorAll("a[download]")).toHaveLength(0);
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:workbook");
  });
});
