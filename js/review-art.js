// Card artwork is composed at print resolution. Screen and PNG use the same coordinates.
const ReviewArt = (() => {
    const ink='#171229', paper='#fff4db', lime='#e0c488', pink='#ffb4a1', lavender='#c8b7dd';
    const number=n=>n.toLocaleString('en-US');
    const months='January February March April May June July August September October November December'.split(' ');
    const pi=Math.PI;
    function draw(c,model,card,art) {
        const {year,items,reads,pages,authors,counts,highlights,nick}=model;
        const {kind,entries}=card;
        const palette={
            poster:['#111719',paper,'#ffcb89'], rhythm:['#f9e4c3','#2c2622','#b83821'],
            first:['#182f39',paper,'#9bdece'],last:['#2d1f37',paper,'#ffb998'],
            authors:['#203d36',paper,'#ecdb99'],favourites:['#ffe0ce','#3f1e2a','#992e40'],
            rereads:['#d4dfcb',ink,'#753e27'],top:['#ffe0ce',ink,'#94384c'],
            shelf:['#15181d',paper,'#cfbca9'],longest:['#3a1c19',paper,'#ffb67a']
        };
        const [bg,fg,accent]=palette[kind];
        const text=(s,x,y,size,color=fg,width=930,style='bold',align='left')=>{
            c.fillStyle=color;c.textAlign=align;
            c.font=style==='italic'?'italic '+size+'px Georgia, serif':style+' '+size+'px Arial, sans-serif';
            c.fillText(String(s),x,y,width);
        };
        function fit(s,x,y,size,color,width,style='bold',align='left') {
            s=String(s);
            c.font=style+' '+size+'px Arial, sans-serif';
            const actual=Math.min(size,Math.max(size*.68,size*width/Math.max(1,c.measureText(s).width)));
            c.font=style+' '+actual+'px Arial, sans-serif';
            if(c.measureText(s).width>width){
                const chars=Array.from(s).slice(0,120);
                while(chars.length && c.measureText(chars.join('')+'…').width>width)chars.pop();
                s=chars.join('')+'…';
            }
            text(s,x,y,actual,color,width,style,align);
        }
        const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};

        function spark(x,y,r,color=accent,n=12,ratio=.44) {
            c.beginPath();
            for(let i=0;i<2*n;i++){
                const a=i*pi/n,rr=i%2?r*ratio:r;
                c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);
            }
            c.closePath();c.fillStyle=color;c.fill();
        }
        function cover(b,x,y,w,rotation=0,shadow=false) {
            const img=art.get(b.id);
            const h=w*1.48;
            // Keep the entire front cover, including title and byline.
            if(img)w=Math.min(w,h*img.width/img.height);
            c.save();c.translate(x,y);c.rotate(rotation);
            c.translate(-w/2,-h/2);
            if(shadow) {
                c.shadowColor='#08031980';c.shadowBlur=34;c.shadowOffsetY=24;c.shadowOffsetX=8;
                rect(0,0,w,h,ink);c.shadowColor='transparent';
            }
            if(img) {
                c.drawImage(img,0,0,w,h);
            } else {
                // A custom type cover stays legible even offline.
                const color=[lime,pink,lavender,paper,'#62ead0','#ff895f'][b.id%6];
                rect(0,0,w,h,color);
                c.save();c.scale(w/300,w/300);
                rect(17,0,2,444,ink);
                fit(b.author,37,44,21,ink,242);
                const words=b.title.split(/\s+/),lines=[];
                c.font='bold 34px Arial';
                let start='';
                for(const word of words){
                    if(start&&c.measureText(start+' '+word).width>247){lines.push(start);start='';}
                    start+=(start?' ':'')+word;
                }
                lines.push(start);
                lines.slice(0,5).forEach((s,i)=>fit(s,35,111+39*i,34,ink,245));
                spark(215,352,65,ink,8,.35);rect(36,399,86,7,ink);
                c.restore();
            }
            if(shadow) {
                const sheen=c.createLinearGradient(0,0,w,0);
                for(const [t,col] of [[0,'#0005'],[.025,'#fff4'],[.045,'#0003'],[.07,'#fff1'],[.15,'#fff0']])sheen.addColorStop(t,col);
                rect(0,0,w,h,sheen);
            }
            c.restore();
        }
        // Small type and full-bleed colour are shared across the edition.
        const center=(s,y,size,color=fg,w=950,style='normal')=>text(s,540,y,size,color,w,style,'center');
        const serif=(s,y,size,color=fg,w=960,italic=false)=>{
            c.fillStyle=color;c.textAlign='center';
            c.font=(italic?'italic ':'')+size+'px Georgia, "Times New Roman",serif';
            c.fillText(s,540,y,w);
        };
        function runningHead(name){
            text(name.toUpperCase(),68,90,31,fg,675,'bold');
            text(year,1011,91,36,fg,215,'normal','right');
            rect(68,122,944,1.8,fg+'65');
        }
        function halo(x,y,r,tint){
            const g=c.createRadialGradient(x,y,0,x,y,r);
            g.addColorStop(0,tint+'ac');g.addColorStop(1,tint+'00');
            rect(0,0,1080,1440,g);
        }
        function fan(list,y,w){
            const mid=(list.length-1)*.5;
            const spread=list.length===4?210:245;
            list.map((b,i)=>({b,d:i-mid})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).forEach(({b,d})=>{
                cover(b,540+d*spread,y+Math.abs(d)*40,w-22*Math.abs(d),d*.205,true);
            });
        }
        const stamp=(b,t)=>new Date(t??b.first).toLocaleDateString('en-GB',{day:'numeric',month:'long'});
        rect(0,0,1080,1440,bg);
        if(kind==='poster'){
            halo(760,703,790,'#297b80');halo(255,783,690,'#bf5f3e');
            center('R E A D I N G   L I S T      /      '+year,104,30,paper,860,'bold');
            serif('My year',267,167);
            serif('in books',427,168,'#ffcb89',950,true);
            fan(highlights,747,357);
            const stats=[[reads,reads===1?'book':'books'],[pages,'pages'],[authors.length,authors.length===1?'author':'authors']];
            stats.forEach(([n,s],i)=>{
                const x=[192,540,888][i],w=[275,380,273][i];
                text(number(n),x,1178,116,paper,w,'normal','center');
                text(s,x,1244,48,'#ffcb89',w,'italic','center');
            });
            rect(76,1304,928,1.5,paper+'77');
            fit(nick||'Year in Review',77,1380,36,paper,485,'normal');
            text(number(items.length)+' unique '+(items.length===1?'title':'titles'),1004,1380,36,paper,410,'normal','right');
        } else if(['first','last','longest'].includes(kind)){
            const b=entries[0],end=kind==='last',long=kind==='longest';
            const date=end?Math.max(...b.dates):b.first;
            runningHead(long?'The longest read':end?(year<new Date().getFullYear()?'Last book of the year':'Last page so far'):'First book of the year');
            // A diffuse echo of this actual cover under the sharp copy.
            const img=art.get(b.id);
            c.save();c.beginPath();c.rect(0,146,1080,834);c.clip();
            if(img){
                c.globalAlpha=.26;c.filter='blur(44px)';
                c.drawImage(img,-90,-260,1260,1800);
            }
            c.restore();
            const veil=c.createLinearGradient(0,144,0,985);
            veil.addColorStop(0,bg);veil.addColorStop(.34,bg+'00');veil.addColorStop(.7,bg+'00');veil.addColorStop(1,bg);
            rect(0,144,1080,845,veil);
            cover(b,540,556,476,end ? .048 : -.048,true);
            serif(long?number(b.pages)+' pages':stamp(b,date),1112,145,accent,952,true);
            fit(b.title,540,1243,69,fg,958,'bold','center');
            fit(b.author,540,1324,46,fg,930,'normal','center');
        } else if(kind==='rhythm') {
            const peak=Math.max(...counts),month=counts.indexOf(peak);
            runningHead('My busiest month');
            serif(months[month],326,196,fg,940,true);
            center(number(peak)+(peak===1?' book finished':' books finished'),426,56);
            fan(entries,687,233);
            counts.forEach((v,i)=>{
                const x=66+i*80,h=248*v/peak,col=v===peak?accent:fg;
                if(v)text(v,x+32,1281-h,34,col,64,'bold','center');
                rect(x+3,1302-h,58,Math.max(3,h),col);
                text(months[i][0],x+32,1362,32,fg,65,'normal','center');
            });
        } else if(kind==='authors'){
            runningHead(number(authors.length)+' distinct '+(authors.length===1?'author':'authors'));
            serif('Most read',336,166,fg,925,true);
            const top=authors.slice(0,5);
            const start=499+(5-top.length)*80;
            top.forEach(([author,count],i)=>{
                const y=start+i*192;
                cover(entries[i],129,y,109,0,true);
                fit(author,228,y+17,62,fg,656);
                text(count,1006,y+25,78,accent,105,'italic','right');
                if(i<top.length-1)rect(229,y+95,777,2,fg+'47');
            });
        } else if(kind==='shelf'){
            runningHead('The whole shelf');
            serif('In reading order',283,111,fg,951,true);
            const n=entries.length,cols=n<=1?1:n<=4?2:n<=9?3:n<=16?4:5;
            const rows=Math.ceil(n/cols),gap=16;
            const w=Math.min((940-(cols-1)*gap)/cols,(981-(rows-1)*gap)/rows/1.48);
            entries.forEach((b,i)=>{
                const row=Math.floor(i/cols),len=Math.min(cols,n-row*cols);
                cover(b,540+(i%cols-(len-1)/2)*(w+gap),819+(row-(rows-1)/2)*(w*1.48+gap),w);
            });
            center((card.part*25+1)+' – '+(card.part*25+n)+'   /   '+items.length,1391,33,accent);
        } else {
            const again=kind==='rereads';
            runningHead(again?'Worth another read':kind==='top'?'Highlights':'My favourites');
            serif(again?'Read again':kind==='top'?'Standouts':'Favourites',321,161,fg,952,true);
            const start=468+(5-entries.length)*87;
            entries.forEach((b,i)=>{
                const y=start+i*193;
                cover(b,129,y,110,0,true);
                c.font='bold 56px Arial';
                if(c.measureText(b.title).width>1010){
                    const chars=Array.from(b.title);
                    let split=Math.ceil(chars.length/2);
                    const space=chars.indexOf(' ',split-3);
                    if(space>0&&space<split+5)split=space;
                    fit(chars.slice(0,split).join(''),224,y-27,45,fg,789);
                    fit(chars.slice(split).join('').trim(),224,y+22,45,fg,789);
                }else fit(b.title,224,y-2,56,fg,789);
                fit(b.author,225,y+70,36,fg,565,'normal');
                const tag=again?b.times+' reads':b.rating?'★ '+b.rating+'/5':'';
                text(tag,1012,y+70,36,accent,203,'bold','right');
            });
        }
    }
    return {draw,months};
})();
