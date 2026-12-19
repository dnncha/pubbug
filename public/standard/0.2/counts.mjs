import { printed } from "./check.mjs"

export function counts(text) {
  const pattern=/(?<![\w.,/⇒<>≥≤\-])((?:\d{1,3}(?:,\d{3})+|\d+))(?:\s+(?:out\s+)?of\s+|\s*\/\s*)((?:\d{1,3}(?:,\d{3})+|\d+))\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)/gi
  const rows=[]
  for(const match of text.matchAll(pattern)) {
    const count=Number(match[1].replaceAll(",",""))
    const total=Number(match[2].replaceAll(",",""))
    const reported=match[3]
    if(!Number.isSafeInteger(total) || total<1 || count>total || reported.length>32) continue
    const entries=[{label:"Count",value:count},{label:"Total",value:total}]
    const result=printed({operation:"percent",reported,unit:"%"},{series:{entries}})
    rows.push({count,total,reported,excerpt:match[0],calculated:result.low,status:result.status})
  }
  return rows
}
