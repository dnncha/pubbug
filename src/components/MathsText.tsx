import katex from "katex";

export function MathsText({text}:{text:string}) {
  const parts=text.split(/(\$\$[^$]{1,2048}\$\$|\$[^$\n]{1,1024}\$)/g);
  let budget=64000;
  return <>{parts.map((part,index)=>{
    if (index%2===0 || index>399 || budget<=0) return part;
    const block=part.startsWith("$$");
    const width=block?2:1;
    try {
      const html=katex.renderToString(part.slice(width,-width),{displayMode:block,output:"mathml",trust:false,maxExpand:100,maxSize:10,strict:"error"});
      budget-=html.length;
      if (budget<0) return part;
      return <span key={index} style={block?{display:"block",overflowX:"auto",paddingBlock:"0.5em"}:undefined} dangerouslySetInnerHTML={{__html:html}}/>;
    } catch {return part;}
  })}</>;
}
