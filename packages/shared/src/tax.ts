export type TaxProfileValue = 'UNREGISTERED' | 'COMPOSITION' | 'REGULAR_GST';
export type InvoiceTypeValue = 'CASH_MEMO' | 'BILL_OF_SUPPLY' | 'GST_TAX_INVOICE';

export interface LineTaxInput {
  qtyUnits: number;
  unitPricePaise: number;
  gstRatePercent: number;
  taxProfile: TaxProfileValue;
}

export interface LineTaxBreakdown {
  qtyUnits: number;
  unitPricePaise: number;
  effectiveGstRatePercent: number;
  subtotalPaise: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  lineTotalPaise: number;
}

export interface InvoiceTotalsBreakdown {
  invoiceType: InvoiceTypeValue;
  subtotalPaise: number;
  gstAmountPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  totalAmountPaise: number;
  lines: LineTaxBreakdown[];
}

export function taxProfileToInvoiceType(taxProfile: TaxProfileValue): InvoiceTypeValue {
  switch (taxProfile) {
    case 'UNREGISTERED':
      return 'CASH_MEMO';
    case 'COMPOSITION':
      return 'BILL_OF_SUPPLY';
    case 'REGULAR_GST':
      return 'GST_TAX_INVOICE';
  }
}

export function calculateLineTaxPaise(input: LineTaxInput): LineTaxBreakdown {
  const lineTotalPaise = Math.round(input.qtyUnits * input.unitPricePaise);

  if (input.taxProfile !== 'REGULAR_GST' || input.gstRatePercent <= 0) {
    return {
      qtyUnits: input.qtyUnits,
      unitPricePaise: input.unitPricePaise,
      effectiveGstRatePercent: 0,
      subtotalPaise: lineTotalPaise,
      gstPaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      lineTotalPaise,
    };
  }

  // Indian retail MRP-inclusive tax extraction in integer paise so subtotal + gst == lineTotal exactly.
  const subtotalPaise = Math.round((lineTotalPaise * 100) / (100 + input.gstRatePercent));
  const gstPaise = lineTotalPaise - subtotalPaise;
  const cgstPaise = Math.floor(gstPaise / 2);
  const sgstPaise = gstPaise - cgstPaise;

  return {
    qtyUnits: input.qtyUnits,
    unitPricePaise: input.unitPricePaise,
    effectiveGstRatePercent: input.gstRatePercent,
    subtotalPaise,
    gstPaise,
    cgstPaise,
    sgstPaise,
    lineTotalPaise,
  };
}

export function calculateInvoiceTotals(
  lines: Array<Omit<LineTaxInput, 'taxProfile'>>,
  taxProfile: TaxProfileValue,
): InvoiceTotalsBreakdown {
  const computedLines = lines.map((line) =>
    calculateLineTaxPaise({ ...line, taxProfile }),
  );

  let subtotalPaise = 0;
  let gstAmountPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let totalAmountPaise = 0;

  for (const line of computedLines) {
    subtotalPaise += line.subtotalPaise;
    gstAmountPaise += line.gstPaise;
    cgstTotalPaise += line.cgstPaise;
    sgstTotalPaise += line.sgstPaise;
    totalAmountPaise += line.lineTotalPaise;
  }

  return {
    invoiceType: taxProfileToInvoiceType(taxProfile),
    subtotalPaise,
    gstAmountPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    totalAmountPaise,
    lines: computedLines,
  };
}
