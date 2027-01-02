// Syntetické testy – žiadne osobné údaje. Spustenie: node tests/parser.test.mjs
import fs from 'fs';
import assert from 'assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const pure = html.match(/\/\*PURE-START\*\/([\s\S]*?)\/\*PURE-END\*\//)[1];
const api = new Function(pure + `
 return {parseRevolutText,parseRevolutCSV,parseAnyImport,applyImport,summarizeTx,seedLegacyHashes,classifyTicker,parseNum,parseDateISO,parsePortfolioBreakdown,summarizePositions,breakdownMismatches,assetColor};`)();
const fx = (a,f,t)=>f===t?a:(f==='EUR'?a*1.16:a/1.16);
let id=0; const newId=()=>'id'+(++id);
const blank=()=>({lots:[],closed:[],deposits:[],divs:[],fees:[],txHashes:[],settings:{typeOverrides:{}}});

// 1) PDF text v tvare pdf.js výstupu (syntetické hodnoty)
const pdfText = `Account Statement USD Transactions Date Symbol Type Quantity Price Side Value Fees Commission
02 Jan 2026 10:00:00 GMT Cash top-up US$1,000.00 US$0 US$0
03 Jan 2026 10:00:00 GMT NVDA Trade - Market 2.00000000 US$100.00 Buy US$200.00 US$0.50 US$0.25
04 Jan 2026 10:00:00 GMT NVDA Dividend US$3.00 US$0 US$0
05 Jan 2026 10:00:00 GMT Custody fee -US$1.20 US$0 US$0
06 Jan 2026 10:00:00 GMT Cash withdrawal -US$50.00 US$0 US$0
EUR Transactions Date Symbol Type Quantity Price Side Value Fees Commission
07 Jan 2026 10:00:00 GMT Cash top-up €500 €0 €0
08 Jan 2026 10:00:00 GMT VUAA Trade - Market 1.50000000 €100.00 Buy €150.00 €0 €0
09 Jan 2026 10:00:00 GMT VUAA Trade - Market 0.50000000 €120.00 Sell €60.00 €0.10 €0
10 Jan 2026 10:00:00 GMT VUAA Stock split 0.25000000 €0 €0 €0`;
const tx = api.parseRevolutText(pdfText);
assert.equal(tx.length, 9, 'PDF počet transakcií');
const st = blank();
// Trezor BTC musí import prežiť nedotknutý
st.lots.push({id:'trezor1',ticker:'BTC',type:'Krypto',qty:0.1,price:50000,cur:'EUR',fee:0,date:'2025-01-01',src:'trezor'});
let n = api.applyImport(st, tx, fx, newId);
assert.deepEqual([n.buy,n.sell,n.dividend,n.fee,n.deposit,n.withdrawal,n.split],[2,1,1,1,2,1,1]);
const nvda = st.lots.find(l=>l.ticker==='NVDA');
assert.equal(nvda.type,'Akcie'); assert.equal(nvda.fee,0.75,'Fees+Commission pri lote');
const vuaa = st.lots.find(l=>l.ticker==='VUAA');
assert.equal(vuaa.type,'ETF');
assert.ok(Math.abs(vuaa.qty-1.25)<1e-9,'split po predaji: (1.5-0.5)+0.25');
assert.equal(st.closed.length,1); assert.ok(Math.abs(st.closed[0].fee-0.10)<1e-9,'poplatok predaja');
assert.equal(st.fees.length,1); assert.equal(st.fees[0].amount,1.2,'custody fee');
assert.equal(st.deposits.reduce((a,d)=>a+d.amount,0),1450);
assert.equal(st.lots.find(l=>l.src==='trezor').qty,0.1,'Trezor nedotknutý');

// 2) Duplicitný import toho istého výpisu nič nepridá
const before = JSON.stringify(st.lots);
n = api.applyImport(st, api.parseRevolutText(pdfText), fx, newId);
assert.equal(n.duplicates,9); assert.equal(JSON.stringify(st.lots),before);

// 3) Mesačný výpis (podmnožina) po celkovom tiež nič nezdvojí
const month = `Account Statement EUR Transactions Date Symbol Type Quantity Price Side Value Fees Commission
07 Jan 2026 10:00:00 GMT Cash top-up €500 €0 €0
08 Jan 2026 10:00:00 GMT VUAA Trade - Market 1.50000000 €100.00 Buy €150.00 €0 €0`;
n = api.applyImport(st, api.parseRevolutText(month), fx, newId);
assert.equal(n.duplicates,2); assert.equal(n.buy,0);

// 4) CSV akcie/ETF – známe stĺpce, európske čísla, bodkočiarka
const csv = `Date;Ticker;Type;Quantity;Price per share;Total Amount;Currency;FX Rate;Fees
2026-02-01;EUNK;BUY;2;100,50;201,00;EUR;1;0,50
2026-02-02;AAPL;BUY;1;200.00;200.00;USD;1.16;0
2026-02-03;EUNK;SELL;1;110,00;110,00;EUR;1;0,25
2026-02-04;EUNK;DIVIDEND;;;5,00;EUR;1;0
2026-02-05;;CASH TOP-UP;;;300,00;EUR;1;0`;
const ctx = api.parseRevolutCSV(csv);
assert.equal(ctx.length,5);
const st2=blank(); n=api.applyImport(st2,ctx,fx,newId);
assert.deepEqual([n.buy,n.sell,n.dividend,n.deposit],[2,1,1,1]);
assert.equal(st2.lots.find(l=>l.ticker==='EUNK').type,'ETF');
assert.equal(st2.lots.find(l=>l.ticker==='AAPL').type,'Akcie');
n=api.applyImport(st2,api.parseRevolutCSV(csv),fx,newId);
assert.equal(n.duplicates,5,'CSV duplicity');

// 5) CSV variant s čiarkami a inými názvami stĺpcov
const csv2 = `Trade date,Symbol,Type,Shares,Price,Amount,Currency,Commission
01.03.2026,CEBL,Market buy,3,50,150,EUR,0.3
02.03.2026,CEBL,Market sell,1,60,60,EUR,0`;
const st3=blank(); n=api.applyImport(st3,api.parseAnyImport(csv2),fx,newId);
assert.deepEqual([n.buy,n.sell],[1,1]);
assert.equal(st3.lots[0].type,'ETF'); assert.equal(st3.lots[0].qty,2);

// 6) FIFO predaj cez dva loty + poplatok
const fifoCsv=`Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,Fees
2024-01-01,NVDA,BUY,1,100,100,USD,0
2025-01-01,NVDA,BUY,1,200,200,USD,0
2026-01-01,NVDA,SELL,1.5,300,450,USD,1.5`;
const st4=blank(); api.applyImport(st4,api.parseRevolutCSV(fifoCsv),fx,newId);
assert.equal(st4.closed.length,2);
assert.equal(st4.closed[0].buyDate,'2024-01-01');
assert.equal(st4.closed[1].qty,0.5);
assert.ok(Math.abs(st4.lots[0].qty-0.5)<1e-9);
assert.ok(Math.abs(st4.closed.reduce((a,x)=>a+x.fee,0)-1.5)<1e-9);

// 7) Klasifikácia a ručné prepnutie
assert.equal(api.classifyTicker('VUAA'),'ETF');
assert.equal(api.classifyTicker('NVDA'),'Akcie');
assert.equal(api.classifyTicker('XXXX',{XXXX:'ETF'}),'ETF');
assert.equal(api.parseNum('1.234,56'),1234.56);
assert.equal(api.parseNum('1,234.56'),1234.56);
assert.equal(api.parseDateISO('21 Dec 2026'),'2026-12-21');

// 8) Krypto riadok z Revolutu sa neimportuje (BTC má Adam len v Trezore)
const cryptoCsv=`Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,Fees
2026-01-01,BTC,BUY,0.01,50000,500,EUR,1`;
const st5=blank(); n=api.applyImport(st5,api.parseRevolutCSV(cryptoCsv),fx,newId);
assert.equal(st5.lots.length,0); assert.equal(n.other,1);


// 9) Portfolio breakdown z PDF textu (syntetické)
const bd = api.parsePortfolioBreakdown ? api.parsePortfolioBreakdown(
 'Portfolio breakdown Symbol Company ISIN Quantity Price Value % of Portfolio VUAA Vanguard S&P 500 Acc UCITS ETF IE00BFMXXD54 1.50000000 €100.00 €150.00 100.00%') : {};
assert.equal(bd.VUAA?.qty,1.5);

// 10) Legacy dáta bez odtlačkov: reimport nesmie zdvojiť nákup ani predaj
const legacy=blank();
legacy.lots.push({id:'l1',ticker:'VUAA',type:'ETF',qty:0.5,price:100,cur:'EUR',fee:0,date:'2026-01-03',src:'revolut'});
legacy.closed.push({ticker:'VUAA',qty:0.5,buyDate:'2026-01-03',sellDate:'2026-01-09',proceeds:60,cost:50,cur:'EUR',src:'revolut'});
const legacyTx=api.parseRevolutText(`Account Statement EUR Transactions Date Symbol Type Quantity Price Side Value Fees Commission
03 Jan 2026 10:00:00 GMT VUAA Trade - Market 1.00000000 €100.00 Buy €100.00 €0 €0
09 Jan 2026 10:00:00 GMT VUAA Trade - Market 0.50000000 €120.00 Sell €60.00 €0 €0`);
n=api.applyImport(legacy,legacyTx,fx,newId);
assert.equal(n.duplicates,2,'legacy dedupe');
assert.equal(legacy.lots[0].qty,0.5);

// 11) Súčty, vyhľadávanie a filtre pozícií (syntetické riadky ako z tabuľky)
const rows=[
 {t:'VUAA',ty:'ETF',src:'revolut',v:1500,c:1200},
 {t:'EUNK',ty:'ETF',src:'revolut',v:500,c:550},
 {t:'NVDA',ty:'Akcie',src:'revolut',v:800,c:600},
 {t:'BTC',ty:'Krypto',src:'trezor',v:2000,c:1000},
];
let sum=api.summarizePositions(rows,'','all','value');
assert.deepEqual([sum.count,sum.totalValue,sum.totalCost,sum.totalGain],[4,4800,3350,1450]);
assert.equal(sum.rows[0].t,'BTC','zoradenie podľa hodnoty');
sum=api.summarizePositions(rows,'','ETF','gain');
assert.deepEqual(sum.rows.map(r=>r.t),['VUAA','EUNK']);
assert.equal(sum.totalGain,250);
sum=api.summarizePositions(rows,'trezor','all','ticker');
assert.deepEqual([sum.count,sum.rows[0].t,sum.totalValue],[1,'BTC',2000]);
sum=api.summarizePositions(rows,'nvd','Akcie','value');
assert.equal(sum.count,1); assert.equal(sum.totalGain,200);
sum=api.summarizePositions(rows,'neexistuje','all','value');
assert.deepEqual([sum.count,sum.totalValue,sum.totalGain],[0,0,0]);
assert.notEqual(api.assetColor('ETF'),api.assetColor('Akcie'));
assert.notEqual(api.assetColor('Akcie'),api.assetColor('Krypto'));

// 12) VUAA nesúlad množstva po importe sa ohlási; Trezor sa do porovnania nepočíta
const lots=[
 {ticker:'VUAA',qty:1.0,src:'revolut'},
 {ticker:'BTC',qty:0.1,src:'trezor'},
 {ticker:'EUNK',qty:2,src:'revolut'},
];
let bad=api.breakdownMismatches(lots,{VUAA:{qty:1.5},EUNK:{qty:2}});
assert.equal(bad.length,1); assert.ok(bad[0].startsWith('VUAA'),'nesúlad VUAA ohlásený');
assert.deepEqual(api.breakdownMismatches(lots,{VUAA:{qty:1},EUNK:{qty:2}}),[]);
bad=api.breakdownMismatches(lots,{BTC:{qty:0.1}});
assert.equal(bad.length,1,'BTC z Trezoru sa nesmie započítať do Revolut breakdown');

console.log('OK – všetky syntetické testy prešli');
