const https=require("https");
const url="https://dveri.com/export/json/moskva";
https.get(url,res=>{
  let d="";
  res.on("data",c=>d+=c);
  res.on("end",()=>{
    const raw=JSON.parse(d);
    const codes=new Set(["169-0009","169-0001","169-0007","169-1195","169-0015","169-1172","169-1176","169-1183"]);
    const products=raw.products||[];
    const hits=[];
    for(const p of products){
      const base=String(p.vendor_code||"");
      const opts=Array.isArray(p.options)?p.options:[];
      const matchBase=codes.has(base);
      const matchOpt=opts.some(o=>codes.has(String(o.vendor_code||"")));
      if(!matchBase && !matchOpt) continue;
      const relevant=opts.filter(o=>{
        const t=String(o.title||"");
        return /230|200/.test(t) || codes.has(String(o.vendor_code||""));
      });
      hits.push({
        title:p.title,
        vendor:base,
        colorId:p.color_id,
        price_dealer:p.price_dealer,
        price:p.price,
        options:opts.map(o=>({title:o.title,vendor:o.vendor_code,pd:o.price_dealer,p:o.price,disc:o.discount_dealer}))
      });
    }
    console.log(JSON.stringify(hits,null,2));
    // also find any Bravo option with 230 in title
    let n230=0, sample=[];
    for(const p of products){
      for(const o of (p.options||[])){
        const t=String(o.title||"");
        if(/230/.test(t) && /Браво|Bravo/i.test(String(p.title||""))){
          n230++;
          if(sample.length<15) sample.push({pt:p.title, ot:o.title, v:o.vendor_code, pd:o.price_dealer, base:p.vendor_code, basePd:p.price_dealer});
        }
      }
    }
    console.log("bravo230count", n230);
    console.log("sample230", JSON.stringify(sample,null,2));
  });
}).on("error",e=>{console.error(e);process.exit(1);});
