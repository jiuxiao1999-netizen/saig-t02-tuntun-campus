// QR Model 2, byte mode, level L. Equal-sized Reed–Solomon blocks only.
// [version, block count, data bytes per block, parity bytes, alignment centers]
const layouts=[
  [1,1,19,7,[]],[2,1,34,10,[6,18]],[3,1,55,15,[6,22]],
  [4,1,80,20,[6,26]],[5,1,108,26,[6,30]],[6,2,68,18,[6,34]],
  [11,4,81,20,[6,30,54]]
]
function multiply(a,b){
  let r=0
  while(b){
    if(b&1)r^=a
    b>>=1
    a=(a<<1)^(a&128?0x11d:0)
  }
  return r
}
function parity(bytes,n){
  let g=[1],root=1
  for(let i=0;i<n;i++){
    g=[...g,0].map((v,j)=>v^multiply(g[j-1]||0,root))
    root=multiply(root,2)
  }
  const rem=Array(n).fill(0)
  for(const byte of bytes){
    const factor=byte^rem.shift()
    rem.push(0)
    for(let i=0;i<n;i++)rem[i]^=multiply(g[i+1],factor)
  }
  return rem
}
function encode(data,version,blocks,size,ecc){
  const bits=[],bytes=[],out=[]
  function put(x,n){for(let i=n-1;i>=0;i--)bits.push((x>>i)&1)}
  put(4,4);put(data.length,version<10?8:16)
  for(const b of data)put(b,8)
  put(0,4)
  for(let i=0;i<bits.length;i+=8)bytes.push(parseInt(bits.slice(i,i+8).join(''),2))
  for(let n=0;bytes.length<size*blocks;n++)bytes.push(n%2?17:236)
  const chunks=Array.from({length:blocks},(_,i)=>bytes.slice(i*size,(i+1)*size))
  const checks=chunks.map(b=>parity(b,ecc))
  for(const group of [chunks,checks])for(let i=0;i<group[0].length;i++)for(const block of group)out.push(block[i])
  return out
}
function bch(value,shift,poly){
  let remainder=value<<shift
  for(let i=31-Math.clz32(remainder);i>=shift;i--)if(remainder>>i&1)remainder^=poly<<(i-shift)
  return value<<shift|remainder
}
const masks=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,
  (x,y)=>((y>>1)+Math.floor(x/3))%2,(x,y)=>x*y%2+x*y%3,
  (x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2]
function matrix(data,layout,mask){
  const [version,,,,centers]=layout,n=17+4*version
  const grid=Array.from({length:n},()=>Array(n).fill(null))
  const set=(x,y,v)=>{if(x>=0&&x<n&&grid[y])grid[y][x]=Number(v)}
  const square=(x,y,r)=>{for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
    const d=Math.max(Math.abs(i),Math.abs(j))
    set(x+i,y+j,r===4?d!==2&&d!==4:d!==1)
  }}
  for(let i=0;i<n;i++){set(i,6,1-i%2);set(6,i,1-i%2)}
  square(3,3,4);square(n-4,3,4);square(3,n-4,4)
  for(const y of centers)for(const x of centers){
    if(x===6&&(y===6||y===n-7)||y===6&&x===n-7)continue
    square(x,y,2)
  }
  if(version>=7){
    const code=bch(version,12,0x1f25)
    for(let i=0;i<18;i++){
      const x=n-11+i%3,y=Math.floor(i/3),bit=code>>i&1
      set(x,y,bit);set(y,x,bit)
    }
  }
  const format=bch(8|mask,10,0x537)^0x5412
  for(let i=0;i<15;i++){
    const bit=format>>i&1
    if(i<8)set(8,i<6?i:i+1,bit)
    else set(i===8?7:14-i,8,bit)
    if(i<8)set(n-1-i,8,bit)
    else set(8,n-15+i,bit)
  }
  set(8,n-8,1)
  let pos=0,up=true
  for(let col=n-1;col>=1;col-=2){
    if(col===6)col--
    for(let j=0;j<n;j++)for(const x of [col,col-1]){
      const y=up?n-1-j:j
      if(grid[y][x]!==null)continue
      const bit=data[pos>>3]>>(7-pos%8)&1
      set(x,y,bit^Number(masks[mask](x,y)===0))
      pos++
    }
    up=!up
  }
  return grid
}
function penalty(grid){
  let score=0,dark=0
  for(const [y,row] of grid.entries()){
    for(const line of [row,grid.map(r=>r[y])]){
      const s=line.join('')
      for(const m of s.matchAll(/0{5,}|1{5,}/g))score+=m[0].length-2
      score+=40*(s.match(/10111010000|00001011101/g)||[]).length
    }
    for(const [x,b] of row.entries()){
      dark+=b
      if(x&&y&&row[x-1]===b&&grid[y-1][x]===b&&grid[y-1][x-1]===b)score+=3
    }
  }
  return score+10*Math.floor(Math.abs(dark/grid.length**2-.5)*20)
}
export function qrSvg(text){
  const bytes=new TextEncoder().encode(text)
  const layout=layouts.find(([v,b,s])=>bytes.length+(v<10?2:3)<=b*s)
  if(!layout)throw Error('服务器地址过长')
  const data=encode(bytes,...layout)
  let best=Infinity,grid
  for(let i=0;i<8;i++){
    const trial=matrix(data,layout,i),cost=penalty(trial)
    if(cost<best){best=cost;grid=trial}
  }
  const size=grid.length+8
  const path=grid.map((row,y)=>row.map((bit,x)=>bit?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'').join('')).join('')
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges" role="img" aria-label="扫码打开豚豚"><rect width="100%" height="100%" fill="white"/><path fill="#102952" d="'+path+'"/></svg>'
}
