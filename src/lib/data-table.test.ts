import {describe,expect,test} from "bun:test";
import {columnTotal,parseCsv,safeFileName,tableToCsv,xlsxFiles} from "./data-table";
const t={title:"Dukaan Hisab",columns:["Naam","Qeemat"],rows:[["Ali, Bhai",'500'],["چائے","25.5"]]};
describe("data table",()=>{
 test("csv escapes and BOM",()=>{const c=tableToCsv(t);expect(c.startsWith("\uFEFF")).toBe(true);expect(c).toContain('"Ali, Bhai",500');expect(c).toContain("چائے,25.5")});
 test("parse roundtrip",()=>{const p=parseCsv(tableToCsv(t));expect(p.columns).toEqual(t.columns);expect(p.rows).toEqual(t.rows)});
 test("total",()=>expect(columnTotal(t,1)).toBe(525.5));
 test("xlsx real parts, numbers numeric, xml escaped",()=>{const f=xlsxFiles({title:"A&B",columns:["X"],rows:[["<b>"],["42"]]});expect(Object.keys(f)).toContain("xl/worksheets/sheet1.xml");expect(f["xl/worksheets/sheet1.xml"]).toContain("&lt;b&gt;");expect(f["xl/worksheets/sheet1.xml"]).toContain("<v>42</v>");expect(f["xl/workbook.xml"]).toContain("A&amp;B")});
 test("filename",()=>expect(safeFileName(" Dukaan Hisab! ")).toBe("dukaan-hisab"));
});
