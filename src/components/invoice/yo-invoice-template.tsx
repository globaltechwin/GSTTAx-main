"use client";

import type { CSSProperties, ReactNode } from "react";
import type { InvoicePrintData } from "@/components/invoice/invoice-template";

const money = (value: number) => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString("en-GB") : "—";

function numberWords(value: number) {
  const whole = Math.floor(Math.abs(value) + 0.000001);
  const paise = Math.round((Math.abs(value) - whole) * 100);
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const underThousand = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`;
    return `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${underThousand(n % 100)}` : ""}`;
  };
  const group = (n: number, unit: string) => n ? `${underThousand(n)} ${unit} ` : "";
  let n = whole;
  let result = group(Math.floor(n / 10000000), "Crore"); n %= 10000000;
  result += group(Math.floor(n / 100000), "Lakh"); n %= 100000;
  result += group(Math.floor(n / 1000), "Thousand"); n %= 1000;
  if (n) result += `${underThousand(n)} `;
  result = `${result.trim() || "Zero"} Rupees`;
  if (paise) result += ` and ${underThousand(paise)} Paise`;
  return `${result} Only`;
}

type Item = InvoicePrintData["items"][number];
const cell: CSSProperties = { border: "1px solid #777", padding: "4px 5px", verticalAlign: "top", overflowWrap: "break-word", wordBreak: "normal", lineHeight: 1.38 };
const head: CSSProperties = { ...cell, textAlign: "center", fontWeight: 700, verticalAlign: "middle" };
const label: CSSProperties = { fontWeight: 700 };
const right: CSSProperties = { textAlign: "right", whiteSpace: "nowrap", overflowWrap: "break-word", wordBreak: "normal", fontVariantNumeric: "tabular-nums" };
const table: CSSProperties = { width: "100%", borderCollapse: "collapse", tableLayout: "fixed" };

function CompanyLogo({ invoice, maxHeight = 76 }: { invoice: InvoicePrintData; maxHeight?: number }) {
  const src = invoice.logoUrl;
  return src ? <img src={src} alt="Company logo" style={{ maxWidth: "100%", maxHeight, objectFit: "contain", display: "block" }} /> : null;
}
function SignatoryBlock({ invoice, hideAuthMarks = false }: { invoice: InvoicePrintData; hideAuthMarks?: boolean }) {
  const sellerName = invoice.companyName ?? invoice.company?.name ?? "";
  const sealSrc = hideAuthMarks ? null : invoice.sealUrl;
  const sigSrc = hideAuthMarks ? null : invoice.signatureUrl;
  const sealW = Math.max(40, Math.min(240, Number(invoice.sealWidth || 90)));
  const sealH = Math.max(40, Math.min(240, Number(invoice.sealHeight || 90)));
  const sigW = Math.max(60, Math.min(320, Number(invoice.signatureWidth || 160)));
  const sigH = Math.max(25, Math.min(140, Number(invoice.signatureHeight || 60)));

  return <>
    <b>For {sellerName}</b><br/>
    {(sealSrc || sigSrc) ? (
      <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "flex-end", marginTop: 4, marginBottom: 2 }}>
        {sealSrc && <img src={sealSrc} alt="Company seal" style={{ width: `${sealW}px`, height: `${sealH}px`, objectFit: "contain", marginRight: sigSrc ? "-14px" : "0px", opacity: 0.92 }} />}
        {sigSrc && <img src={sigSrc} alt="Authorised signature" style={{ width: `${sigW}px`, height: `${sigH}px`, objectFit: "contain", objectPosition: "right bottom", position: "relative", zIndex: 1 }} />}
      </div>
    ) : (
      <div style={{ height: 48 }} />
    )}
    <br/>Authorised Signatory
  </>;
}
function SellerText({ invoice }: { invoice: InvoicePrintData }) {
  const c = invoice.company;
  const name = invoice.companyName ?? c?.name ?? "";
  const address = invoice.companyAddress ?? c?.address ?? "";
  const phone = invoice.companyPhone ?? invoice.phone ?? c?.phone ?? "";
  const state = invoice.companyState ?? c?.state ?? "";
  const stateCode = invoice.companyStateCode ?? c?.stateCode ?? "";
  const gstNo = invoice.companyGstin ?? c?.gstNo ?? "";
  return <>
    <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 3, marginTop: 3 }}>{name}</div>
    <div style={{ whiteSpace: "pre-line" }}>{address}</div>
    {phone && <div>Phone: {phone}</div>}
    {(state || stateCode) && <div>State: {state || "—"}{stateCode ? `  Code: ${stateCode}` : ""}</div>}
    <div>GSTIN: {gstNo || "—"}</div>
  </>;
}
function BuyerText({ invoice }: { invoice: InvoicePrintData }) {
  const buyer = invoice.billToCompany || invoice.toCompany;
  return <>
    <div style={{ fontWeight: 700 }}>{invoice.billToName || buyer?.name || ""}</div>
    <div style={{ whiteSpace: "pre-line" }}>{invoice.billToAddress || buyer?.address || ""}</div>
    <div>State: {invoice.billToState || buyer?.state || "—"}{(invoice.billToStateCode || buyer?.stateCode) ? `  Code: ${invoice.billToStateCode || buyer?.stateCode}` : ""}</div>
    <div>GSTN: {invoice.billToGstin || buyer?.gstNo || "—"}</div>
  </>;
}
function Field({ name, value }: { name: string; value: ReactNode }) {
  return <tr><td style={{ ...cell, width: "48%", fontWeight: 700 }}>{name}</td><td style={cell}>{value || "—"}</td></tr>;
}
function Totals({ invoice, subtotal, discount, cgst, sgst, igst, total, roundOff, proforma }: {
  invoice: InvoicePrintData; subtotal: number; discount: number; cgst: number; sgst: number; igst: number; total: number; roundOff: number; proforma: boolean;
}) {
  const rows: [string, number, boolean?][] = [["Sub Total", subtotal], [proforma ? "Disc Amount" : "Discount Amount", discount], ["Rounded Off", roundOff]];
  if (proforma && igst > 0) rows.push(["IGST Amount", igst]);
  else {
    if (cgst > 0) rows.push(["CGST Amount", cgst]);
    if (sgst > 0) rows.push(["SGST Amount", sgst]);
    if (igst > 0) rows.push(["IGST Amount", igst]);
  }
  if (proforma && igst === 0 && (cgst + sgst) > 0) rows.push(["GST Amount", cgst + sgst]);
  return <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}><tbody>
    {rows.map(([name, amount]) => <tr key={name}><td style={{ padding: "2px 3px", fontWeight: 700 }}>{name}</td><td style={{ ...right, padding: "2px 3px" }}>₹. {money(amount)}</td></tr>)}
    <tr><td style={{ padding: "4px 3px", fontWeight: 700 }}>Grand Total</td><td style={{ ...right, padding: "4px 3px", fontWeight: 700 }}>₹. {money(total)}</td></tr>
  </tbody></table>;
}

export function YoInvoiceTemplate({ invoice, hideAuthMarks = false }: { invoice: InvoicePrintData; hideAuthMarks?: boolean }) {  const proforma = invoice.documentType === "PROFORMA";
  const company = invoice.company;
  const subtotal = invoice.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const discount = Math.min(Math.max(0, Number(invoice.discountAmount || 0)), subtotal);
  const discountFactor = subtotal > 0 ? (subtotal - discount) / subtotal : 0;
  let cgst = 0, sgst = 0, igst = 0;
  const taxRows = invoice.items.map((item) => {
    const base = Number(item.amount || 0) * discountFactor;
    const type = item.gstType || invoice.taxType;
    const itemCgstRate = Number(item.cgstRate || 0);
    const itemSgstRate = Number(item.sgstRate || 0);
    const itemIgstRate = Number(item.igstRate || 0);
    const cRate = itemCgstRate > 0 ? itemCgstRate : Number(invoice.cgstRate || 0);
    const sRate = itemSgstRate > 0 ? itemSgstRate : Number(invoice.sgstRate || 0);
    const iRate = itemIgstRate > 0 ? itemIgstRate : Number(invoice.igstRate || 0);
    const c = type === "CGST_SGST" ? base * cRate / 100 : 0;
    const s = type === "CGST_SGST" ? base * sRate / 100 : 0;
    const i = type === "IGST" ? base * iRate / 100 : 0;
    cgst += c; sgst += s; igst += i;
    const effectiveRate = type === "IGST" ? iRate : type === "CGST_SGST" ? cRate + sRate : 0;
    return { base, type, tax: c + s + i, rate: effectiveRate, igst: i };
  });
  const tax = cgst + sgst + igst;
  const exactTotal = subtotal - discount + tax;
  const roundOff = Number(invoice.roundOff || 0);
  const total = Math.round((exactTotal + roundOff) * 100) / 100;
  const due = total;
  const totalQty = invoice.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const hsnMap = new Map<string, { hsn: string; rate: number; taxable: number; tax: number; type: string }>();
  invoice.items.forEach((item, index) => {
    const row = taxRows[index];
    const hsn = item.hsn || item.sac || "—";
    const key = `${hsn}|${row.rate}|${row.type}`;
    const current = hsnMap.get(key) || { hsn, rate: row.rate, taxable: 0, tax: 0, type: row.type };
    current.taxable += row.base; current.tax += row.tax; hsnMap.set(key, current);
  });
  const hsnRows = Array.from(hsnMap.values());
  const shell: CSSProperties = { width: "190mm", maxWidth: "190mm", minHeight: "281mm", margin: "0 auto", padding: "7mm", boxSizing: "border-box", background: "#fff", color: "#111", border: "1px solid #777", fontFamily: "Arial, Helvetica, sans-serif", fontSize: 12, lineHeight: 1.22, display: "flex", flexDirection: "column" };
  const logoSrc = invoice.logoUrl || company?.logoUrl;

  const proformaDocument = <>
    <table style={table}><colgroup><col style={{ width: "76%" }}/><col style={{ width: "24%" }}/></colgroup><tbody>
      <tr>
        <td style={{ ...cell, borderBottom: 0 }}><SellerText invoice={invoice}/></td>
        <td style={{ ...cell, borderBottom: 0, textAlign: "center", verticalAlign: "middle" }}><CompanyLogo invoice={invoice} maxHeight={88}/></td>
      </tr>
      <tr><td colSpan={2} style={{ ...head, fontSize: 19, padding: "7px" }}>Proforma Invoice</td></tr>
      <tr>
        <td style={cell}><BuyerText invoice={invoice}/></td>
        <td style={{ ...cell, padding: 0 }}><table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}><tbody>
          <Field name="Proforma No" value={invoice.invoiceNo || invoice.orderId}/><Field name="Date" value={date(invoice.date)}/><Field name="PO No" value={invoice.poNumber || "—"}/><Field name="PO Date" value={date(invoice.poDate)}/>
        </tbody></table></td>
      </tr>
      <tr><td colSpan={2} style={cell}><b>Kind Attn :</b> {invoice.kindAttn || "—"}<span style={{ float: "right" }}><b>Mobile No :</b> {invoice.mobileNo || "—"}</span></td></tr>
      <tr><td colSpan={2} style={cell}><b>Dear Sir,</b><br/>We are pleased to confirm your order for the following product as per terms and conditions mentioned below.</td></tr>
    </tbody></table>
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <table style={{ ...table, marginTop: 0, flex: 1, height: "100%", fontSize: 13 }}><colgroup>{["5%","19%","9%","3%","8%","5%","5%","8%"].map((w,i)=><col key={i} style={{width:w}}/>)}</colgroup><thead><tr>{["Sl No","Description of Goods","HSN Code","Qty","Rate","Per","Tax (%)","Amount"].map(h=><th key={h} style={head}>{h}</th>)}</tr></thead><tbody>
        {invoice.items.map((item,index)=><tr key={item.id || index}><td style={{...cell,textAlign:"center"}}>{index+1}</td><td style={cell}>{item.description || ""}</td><td style={{...cell,textAlign:"center"}}>{item.hsn || item.sac || ""}</td><td style={{...cell,textAlign:"center"}}>{item.quantity}</td><td style={{...cell,...right}}>{money(Number(item.price || 0))}</td><td style={{...cell,textAlign:"center"}}>{item.per || item.unit || "Nos"}</td><td style={{...cell,textAlign:"center"}}>{taxRows[index].rate}%</td><td style={{...cell,...right}}>{money(Number(item.amount || 0))}</td></tr>)}
        <tr>{Array.from({length:8}).map((_,i)=><td key={i} style={{...cell,borderTop:0,borderBottom:0,height:"100%"}}/>)}</tr>
        <tr><td colSpan={3} style={{...cell,textAlign:"right",fontWeight:500}}>Total</td><td style={{...cell,textAlign:"center",fontWeight:700}}>{totalQty}</td><td colSpan={4} style={cell}/></tr>
      </tbody></table>
    </div>
    <table style={{...table,marginTop:0}}><colgroup><col style={{width:"58%"}}/><col style={{width:"42%"}}/></colgroup><tbody><tr>
      <td style={cell}><b>Bank Detail</b><br/>BENEFICIARY NAME: {invoice.bankHolderName || company?.bankHolderName || company?.name || ""}<br/>BANK NAME: {invoice.bankName || company?.bankName || ""}<br/>A/C NO: {invoice.bankAccountNumber || company?.bankAccountNumber || ""}<br/>BRANCH: {invoice.bankBranchName || company?.bankBranchName || ""}<br/>IFSC CODE: {invoice.bankIfscCode || company?.bankIfscCode || ""}</td>
      <td style={{...cell,verticalAlign:"top"}}><Totals invoice={invoice} subtotal={subtotal} discount={discount} cgst={cgst} sgst={sgst} igst={igst} total={total} roundOff={roundOff} proforma/></td>
    </tr>
<tr><td colSpan={2} style={cell}><b>Amount Chargeable (In Words) :</b> {numberWords(total)}</td></tr><tr><td colSpan={2} style={{...cell,textAlign:"right",verticalAlign:"bottom",borderBottom:"1px solid #777"}}><SignatoryBlock invoice={invoice} hideAuthMarks={hideAuthMarks}/></td></tr></tbody></table>  </>;

  const taxDocument = <>
    <div style={{ textAlign:"right",fontWeight:700,padding:"0 4px 3px" }}>Original - Buyer&apos;s copy</div>
    <table style={table}><colgroup><col style={{width:"58%"}}/><col style={{width:"42%"}}/></colgroup><tbody>
      <tr><td colSpan={2} style={{ ...head, fontSize: 17, padding: "7px" }}>Tax Invoice</td></tr>
      <tr>
        <td style={{...cell,verticalAlign:"top"}}><div style={{display:"flex",gap:8,alignItems:"flex-start"}}>{logoSrc && <div style={{width:"24%",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}><CompanyLogo invoice={invoice} maxHeight={86}/></div>}<div style={{flex:1,minWidth:0}}><SellerText invoice={invoice}/></div></div></td>
        <td style={{...cell,padding:0,verticalAlign:"top"}}>
          <table style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed"}}>
            <colgroup><col style={{width:"29%"}}/><col style={{width:"21%"}}/><col style={{width:"29%"}}/><col style={{width:"21%"}}/></colgroup>
            <tbody>
              {[
                ["Invoice No.", invoice.invoiceNo || invoice.orderId, "Dated", date(invoice.date)],
                ["Supplier Ref.", "—", "Terms of Payment", "Immediate Payment"],
                ["Buyer’s Order No.", invoice.poNumber || "—", "Dated", date(invoice.poDate)],
                ["Delivery Challan No.", invoice.challanNo || "—", "Dated", date(invoice.dateOfSupply)],
                ["Delivered Through", invoice.transportMode || "—", "Destination", invoice.placeOfSupply || "—"],
              ].map((row, index) => <tr key={index}>
                <td style={{...cell,fontWeight:700,fontSize:11.5,overflowWrap:"anywhere"}}>{row[0]}</td>
                <td style={{...cell,fontSize:11.5,overflowWrap:"anywhere"}}>{row[1] || "—"}</td>
                <td style={{...cell,fontWeight:700,fontSize:11.5,overflowWrap:"anywhere"}}>{row[2]}</td>
                <td style={{...cell,fontSize:11.5,overflowWrap:"anywhere"}}>{row[3] || "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </td>
      </tr>
      <tr><td colSpan={2} style={cell}><b>Buyer</b><br/><BuyerText invoice={invoice}/></td></tr>
    </tbody></table>
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <table style={{...table,marginTop:0,flex:1,height:"100%"}}><colgroup>{["4%","28%","9%","7%","5%","8%","11%","7%","10%","11%"].map((w,i)=><col key={i} style={{width:w}}/>)}</colgroup><thead><tr>{["S.No","Description of Goods","HSN/SAC","Quantity","UOM","Rate","Amount","Tax (%)","GST","Total"].map(h=><th key={h} style={head}>{h}</th>)}</tr></thead><tbody>
        {invoice.items.map((item,index)=>{const row=taxRows[index];const amount=Number(item.amount||0);return <tr key={item.id||index}><td style={{...cell,textAlign:"center"}}>{index+1}</td><td style={cell}>{item.description||""}</td><td style={{...cell,textAlign:"center"}}>{item.hsn||item.sac||""}</td><td style={{...cell,textAlign:"center"}}>{item.quantity}</td><td style={{...cell,textAlign:"center"}}>{item.per||item.unit||"Nos"}</td><td style={{...cell,...right,whiteSpace:"nowrap",minWidth:"95px"}}>{money(Number(item.price||0))}</td><td style={{...cell,...right}}>{money(amount)}</td><td style={{...cell,textAlign:"center"}}>{row.rate}%</td><td style={{...cell,...right}}>{money(row.tax)}</td><td style={{...cell,...right}}>{money(amount+row.tax)}</td></tr>})}
        <tr>{Array.from({length:10}).map((_,i)=><td key={i} style={{...cell,borderTop:0,borderBottom:0,height:"100%"}}/>)}</tr>
        <tr><td colSpan={3} style={{...cell,textAlign:"right",fontWeight:700}}>Total</td><td style={{...cell,textAlign:"center",fontWeight:700}}>{totalQty}</td><td style={cell}/><td style={cell}/><td style={{...cell,...right,fontWeight:700}}>{money(subtotal)}</td><td style={cell}/><td style={{...cell,...right,fontWeight:700}}>{money(tax)}</td><td style={{...cell,...right,fontWeight:700}}>{money(subtotal+tax)}</td></tr>
      </tbody></table>
    </div>
    <table style={{...table,marginTop:0}}><colgroup><col style={{width:"66%"}}/><col style={{width:"34%"}}/></colgroup><tbody>
      <tr><td style={cell}><b>Amount Chargeable (In Words) :</b> {numberWords(total)}</td><td style={cell}><div style={{display:"flex",justifyContent:"space-between"}}><b>Rounded Off:</b><span>₹. {money(roundOff)}</span></div><div style={{display:"flex",justifyContent:"space-between"}}><b>Total Amount:</b><span>₹. {money(total)}</span></div><div style={{display:"flex",justifyContent:"space-between"}}><b>Due Amount:</b><span>₹. {money(due)}</span></div><div style={{textAlign:"right",fontWeight:700}}>Inclusive of All Taxes.</div></td></tr>
      <tr><td colSpan={2} style={cell}><b>HSN/SAC Tax Summary</b><table style={{...table,marginTop:3}}><colgroup><col style={{width:"25%"}}/><col style={{width:"25%"}}/><col style={{width:"25%"}}/><col style={{width:"25%"}}/></colgroup><thead><tr><th style={head}>HSN/SAC</th><th style={head}>Taxable Value</th><th style={head}>Tax Type / Rate</th><th style={head}>Tax Amount</th></tr></thead><tbody>{hsnRows.map((r,i)=><tr key={`${r.hsn}-${r.rate}-${i}`}><td style={cell}>{r.hsn}</td><td style={{...cell,...right}}>{money(r.taxable)}</td><td style={{...cell,textAlign:"center"}}>{r.type === "IGST" ? "IGST" : r.type === "CGST_SGST" ? "GST (CGST + SGST)" : "No GST"} ({r.rate}%)</td><td style={{...cell,...right}}>{money(r.tax)}</td></tr>)}<tr><td style={{...cell,fontWeight:700}}>Total</td>
      <td style={{...cell,...right,fontWeight:700}}>{money(hsnRows.reduce((s,r)=>s+r.taxable,0))}</td>
      <td style={cell}/>
      <td style={{...cell,...right,fontWeight:700}}>{money(tax)}</td></tr></tbody></table><div style={{marginTop:4}}><b>Tax Amount (In Words) :</b> {numberWords(tax)}</div></td></tr>
      <tr><td colSpan={2} style={cell}><b>Bank Detail</b><br/>BENEFICIARY: {invoice.bankHolderName || company?.bankHolderName || company?.name || ""}<br/>BANK NAME: {invoice.bankName || company?.bankName || ""}<br/>A/C NO: {invoice.bankAccountNumber || company?.bankAccountNumber || ""}<br/>IFSC CODE: {invoice.bankIfscCode || company?.bankIfscCode || ""}<br/>BRANCH: {invoice.bankBranchName || company?.bankBranchName || ""}</td></tr>
      {invoice.termsAndConditions?.trim() && <tr><td colSpan={2} style={{...cell,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><b>Terms &amp; Conditions</b><br/>{invoice.termsAndConditions}</td></tr>}
      <tr><td colSpan={2} style={cell}><b>Declaration</b> Computerized generated Invoice. Signature not required <span style={{float:"right"}}>E &amp; OE</span></td></tr>
      <tr><td colSpan={2} style={{...cell,textAlign:"right",verticalAlign:"bottom",borderTop:0}}><SignatoryBlock invoice={invoice} hideAuthMarks={hideAuthMarks}/></td></tr>    
</tbody></table>
  </>;

  return <div id="invoice-print" className="yo-invoice-print" style={shell}>
    {proforma ? proformaDocument : taxDocument}
    <style>{`
      .yo-invoice-print, .yo-invoice-print * { box-sizing: border-box; }
      .yo-invoice-print table { page-break-inside: auto; }
      .yo-invoice-print tr { break-inside: avoid; page-break-inside: avoid; }
      @page { size: A4 portrait; margin: 0; }
      @media print {
        html, body { width: 210mm !important; min-width: 210mm !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
        #invoice-print.yo-invoice-print { width: 210mm !important; min-height: 297mm !important; max-width: none !important; margin: 0 !important; padding: 8mm 10mm !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; display: flex !important; flex-direction: column !important; }
        .yo-invoice-print table { width: 100% !important; }
      }
    `}</style>
  </div>;
}
