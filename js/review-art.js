// Card artwork is composed at print resolution. Screen and PNG use the same coordinates.
const ReviewArt = (() => {
    const ink='#171229', paper='#fff4db', lime='#e0c488', pink='#ffb4a1', lavender='#c8b7dd';
    const number=n=>n.toLocaleString('en-US');
    const months='January February March April May June July August September October November December'.split(' ');
    const pi=Math.PI;
    const palettes={
        poster:['#111719',paper,'#ffcb89'], rhythm:['#f9e4c3','#2c2622','#b83821'],
        first:['#182f39',paper,'#9bdece'],last:['#2d1f37',paper,'#ffb998'],
        authors:['#203d36',paper,'#ecdb99'],favourites:['#ffe0ce','#3f1e2a','#992e40'],
        rereads:['#d4dfcb',ink,'#753e27'],top:['#ffe0ce',ink,'#94384c'],
        shelf:['#15181d',paper,'#cfbca9'],longest:['#3a1c19',paper,'#ffb67a'],
        genre:['#e8cfd8','#30162b','#8b253f'],language:['#193743',paper,'#a9e3ce'],
        country:['#ebe2c6','#282b25','#30604b'],pages:['#271d37',paper,'#edbb8d'],
        editions:['#211c1a',paper,'#e1c587']
    };
    function draw(c,model,card,art,viewport=null) {
        const {height=1440,width=1080,top=0,bottom=0,left=0,right=0}=viewport||{};
        const extra=height-1440;
        const grow=Math.min(1,extra/600);
        const offset=(width-1080)/2;
        const {year,items,reads,pages,authors,counts,highlights,nick}=model;
        const {kind,entries}=card;
        const [bg,fg,accent]=palettes[card.slide?.palette||kind];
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
            rect(-offset-left,-top,width+left+right,height+top+bottom,g);
        }
        function fan(list,y,w){
            const mid=(list.length-1)*.5;
            const spread=list.length===4?210:245;
            list.map((b,i)=>({b,d:i-mid})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).forEach(({b,d})=>{
                cover(b,540+d*spread,y+Math.abs(d)*40,w-22*Math.abs(d),d*.205,true);
            });
        }
        const stamp=(b,t)=>new Date(t??b.first).toLocaleDateString('en-GB',{day:'numeric',month:'long'});
        rect(-left,-top,width+left+right,height+top+bottom,bg);
        c.translate(offset,0);
        function paragraph(s,topY,bottomY,size){
            let lines;
            for(;;size-=2){
                lines=[];
                c.font=size+'px Arial, sans-serif';
                let line='';
                for(const word of s.split(' ')){
                    if(line&&c.measureText(line+' '+word).width>900){lines.push(line);line='';}
                    for(const ch of word){
                        if(c.measureText(line+ch).width>900){lines.push(line);line='';}
                        line+=ch;
                    }
                    line+=' ';
                }
                lines.push(line);
                if(lines.length*size*1.29<bottomY-topY||size<=21)break;
            }
            const mid=(topY+bottomY)/2;
            lines.forEach((s,i)=>center(s.trim(),mid+(i-(lines.length-1)/2)*size*1.29+size*.33,size,fg,914));
        }
        if(kind==='personal'){
            const {label,heading,layout,text:body,layers}=card.slide;
            if(layout==='free'){
                const colors={accent,fg,bg,paper,ink};
                for(const layer of layers){
                    const {type,x,y,w,h,size,color='fg',rotate=0,opacity=1}=layer;
                    const cy=y+extra*({top:0,middle:.5,bottom:1}[layer.pin]??y/1440);
                    c.save();c.globalAlpha=opacity;c.translate(x,cy);c.rotate(rotate*pi/180);
                    if(type==='cover')cover(entries[layer.book],0,0,w,0,true);
                    if(type==='rect')rect(-w/2,-h/2,w,h,colors[color]);
                    if(type==='spark')spark(0,0,w/2,colors[color]);
                    if(type==='circle'){c.beginPath();c.arc(0,0,w/2,0,pi*2);c.fillStyle=colors[color];c.fill();}
                    if(type==='text'){
                        const style=layer.font||'normal';
                        c.font=(style==='serif'?'normal':style)+' '+size+'px '+(['serif','italic'].includes(style)?'Georgia,serif':'Arial,sans-serif');
                        c.textAlign=layer.align||'center';c.textBaseline='middle';
                        c.fillStyle=colors[color];c.fillText(layer.value,0,0,w);
                    }
                    c.restore();
                }
            }else{
                runningHead(label);
                if(layout==='essay'){
                    spark(540,277+extra*.11,69,accent,16,.33);
                    serif(heading,518+extra*.23,126+grow*15,accent,935,true);
                    paragraph(body,604+extra*.26,1210+extra*.78,62+grow*9);
                    rect(388,1318+extra*.89,304,3,accent);
                }else{
                    serif(heading,299+extra*.11,122+grow*14,accent,930,true);
                    const y=610+extra*.41;
                    if(layout==='spotlight')cover(entries[0],540,y,339+grow*140,-.055,true);
                    if(layout==='collection')fan(entries,y-14,308+grow*94);
                    if(layout==='pair')entries.forEach((b,i)=>cover(b,324+432*i,y,337+grow*57,i ? .051:-.051,true));
                    paragraph(body,930+extra*.65,1366+extra*.95,52+grow*10);
                }
            }
        } else if(kind==='pages'){
            runningHead('Pages by finish month');
            serif(number(pages),392+extra*.14,243+grow*40,accent);
            serif('pages read',511+extra*.23,100+grow*15,fg,950,true);
            const peak=Math.max(...card.monthly);
            const baseline=1110+extra*.77;
            card.monthly.forEach((n,i)=>{
                const x=70+i*80,h=n/peak*(390+extra*.26);
                const col=n===peak?accent:fg;
                rect(x,baseline-Math.max(4,h),54,Math.max(4,h),col);
                if(n)text(number(n),x+27,baseline-h-18,29+grow*4,col,74,'normal','center');
                text(months[i][0],x+27,baseline+49,32+grow*6,fg,65,'normal','center');
            });
            rect(68,1225+extra*.85,944,2,fg+'66');
            center(number(card.mean)+' pages per read'+(card.n<reads?' · '+card.n+' with page counts':''),1333+extra*.91,50+grow*8,accent);
        } else if(kind==='editions'){
            runningHead('Publication years');
            const [a,b]=entries;
            serif(number(b.published-a.published),357+extra*.13,189+grow*27,accent);
            serif('years apart',471+extra*.19,102+grow*9,fg,930,true);
            entries.forEach((book,i)=>{
                const x=298+484*i;
                cover(book,x,812+extra*.49,348+grow*76,i ? .052:-.052,true);
                text(book.published,x,1222+extra*.85,98+grow*20,accent,420,'italic','center');
                fit(book.title,x,1316+extra*.91,42+grow*8,fg,435,'normal','center');
            });
        } else if(kind==='genre'||kind==='country'||kind==='language'){
            const groups=card.groups,shown=groups.slice(0,4);
            runningHead(kind==='genre'?'Most read genres':kind==='country'?'Countries in my reading':'Languages of the year');
            const name=groups.length===1?kind:card.name.toLowerCase();
            serif(number(groups.length)+' '+name,326+extra*.12,147+grow*13,accent,940,true);
            if(kind==='language'){
                fan(entries,644+extra*.39,300+grow*90);
                shown.forEach(({label,count},i)=>{
                    const y=1153+extra*.81+(i-(shown.length-1)/2)*(118+grow*27);
                    fit(label,85,y,61+grow*10,fg,714,'normal');
                    text(number(count),990,y,71+grow*10,accent,178,'italic','right');
                    if(i<shown.length-1)rect(85,y+39,900,2,fg+'44');
                });
            }else{
                const step=244+extra*.18;
                shown.forEach(({label,count,book},i)=>{
                    const y=865+extra*.58+(i-(shown.length-1)/2)*step;
                    const x=258+grow*50;
                    cover(book,134+grow*24,y,128+grow*50,0,true);
                    fit(label,x,y-6,54+grow*6,fg,620-grow*50,'normal');
                    text(number(count),1008,y-5,72+grow*6,accent,113,'italic','right');
                    const width=1005-x;
                    if(kind==='country'){
                        for(let j=0;j<32;j++){
                            c.fillStyle=j<Math.round(32*count/groups[0].count)?accent:fg+'38';
                            c.beginPath();c.arc(x+10+j*width/32,y+51,8,0,pi*2);c.fill();
                        }
                    }else{
                        rect(x,y+47,width,11,fg+'26');rect(x,y+47,width*count/groups[0].count,11,accent);
                    }
                });
            }
        } else if(kind==='poster'){
            halo(760,703+extra*.5,790+extra*.35,'#297b80');halo(255,783+extra*.5,690+extra*.35,'#bf5f3e');
            center('R E A D I N G   L I S T      /      '+year,104+extra*.065,30+grow*6,paper,860,'bold');
            serif('My year',267+extra*.16,167+grow*28);
            serif('in books',427+extra*.24,168+grow*24,'#ffcb89',950,true);
            fan(highlights,747+extra*.53,357+grow*73);
            const stats=[[reads,reads===1?'book':'books'],[pages,'pages'],[authors.length,authors.length===1?'author':'authors']];
            stats.forEach(([n,s],i)=>{
                const x=[192,540,888][i],w=[275,380,273][i];
                text(number(n),x,1178+extra*.86,116+grow*18,paper,w,'normal','center');
                text(s,x,1244+extra*.88,48+grow*9,'#ffcb89',w,'italic','center');
            });
            rect(76,1304+extra*.95,928,1.5,paper+'77');
            fit(nick||'Year in Review',77,1380+extra*.97,36,paper,485,'normal');
            text(number(items.length)+' unique '+(items.length===1?'title':'titles'),1004,1380+extra*.97,36,paper,410,'normal','right');
        } else if(['first','last','longest'].includes(kind)){
            const b=entries[0],end=kind==='last',long=kind==='longest';
            const date=end?Math.max(...b.dates):b.first;
            runningHead(long?'The longest read':end?(year<new Date().getFullYear()?'Last book of the year':'Last page so far'):'First book of the year');
            // A diffuse echo of this actual cover under the sharp copy.
            const img=art.get(b.id);
            c.save();c.beginPath();c.rect(-offset,146,width,834+extra*.73);c.clip();
            if(img){
                c.globalAlpha=.26;c.filter='blur(44px)';
                c.drawImage(img,-90-offset,-260,width+180,1800+extra*.73);
            }
            c.restore();
            const veil=c.createLinearGradient(0,144,0,985+extra*.73);
            veil.addColorStop(0,bg);veil.addColorStop(.34,bg+'00');veil.addColorStop(.7,bg+'00');veil.addColorStop(1,bg);
            rect(-offset,144,width,845+extra*.73,veil);
            cover(b,540,556+extra*.37,476+Math.min(230,extra*.35),end ? .048 : -.048,true);
            serif(long?number(b.pages)+' pages':stamp(b,date),1112+extra*.78,145+grow*13,accent,952,true);
            fit(b.title,540,1243+extra*.86,69+grow*6,fg,958,'bold','center');
            fit(b.author,540,1324+extra*.89,46+grow*6,fg,930,'normal','center');
        } else if(kind==='rhythm') {
            const peak=Math.max(...counts),month=counts.indexOf(peak);
            runningHead('My busiest month');
            serif(months[month],326+extra*.14,196+grow*18,fg,940,true);
            center(number(peak)+(peak===1?' book finished':' books finished'),426+extra*.17,56+grow*8);
            fan(entries,687+extra*.41,233+grow*80);
            counts.forEach((v,i)=>{
                const x=66+i*80,h=(248+extra*.29)*v/peak,col=v===peak?accent:fg;
                if(v)text(v,x+32,1281+extra*.93-h,34,col,64,'bold','center');
                rect(x+3,1302+extra*.93-h,58,Math.max(3,h),col);
                text(months[i][0],x+32,1362+extra*.95,32+grow*6,fg,65,'normal','center');
            });
        } else if(kind==='authors'){
            runningHead(number(authors.length)+' distinct '+(authors.length===1?'author':'authors'));
            serif('Most read',336+extra*.12,166+grow*19,fg,925,true);
            const top=authors.slice(0,5);
            const step=192+extra*.18;
            const start=499+extra*.21+(5-top.length)*step*.42;
            top.forEach(([author,count],i)=>{
                const y=start+i*step;
                cover(entries[i],129+grow*32,y,109+grow*65,0,true);
                fit(author,228+grow*64,y+17,62,fg,656-grow*64);
                text(count,1006,y+25,78,accent,105,'italic','right');
                if(i<top.length-1)rect(229+grow*64,y+step/2,777-grow*64,2,fg+'47');
            });
        } else if(kind==='shelf'){
            runningHead('The whole shelf');
            serif('In reading order',283+extra*.09,111+grow*15,fg,951,true);
            const n=entries.length,cols=n<=1?1:n<=4?2:n<=9?3:n<=16?4:5;
            const rows=Math.ceil(n/cols),gap=16;
            const w=Math.min((940-(cols-1)*gap)/cols,(981+extra*.83-(rows-1)*gap)/rows/1.48);
            entries.forEach((b,i)=>{
                const row=Math.floor(i/cols),len=Math.min(cols,n-row*cols);
                cover(b,540+(i%cols-(len-1)/2)*(w+gap),819+extra*.51+(row-(rows-1)/2)*(w*1.48+gap),w);
            });
            center((card.part*25+1)+' – '+(card.part*25+n)+'   /   '+items.length,1391+extra*.95,33+grow*6,accent);
        } else {
            const again=kind==='rereads';
            runningHead(again?'Reads through '+year:kind==='top'?'Highlights':'My favourites');
            serif(again?'Read again':kind==='top'?'Standouts':'Favourites',321+extra*.1,161+grow*20,fg,952,true);
            const step=193+extra*.18;
            const start=468+extra*.21+(5-entries.length)*step*.45;
            const dx=grow*75;
            entries.forEach((b,i)=>{
                const y=start+i*step;
                cover(b,129+grow*36,y,110+grow*68,0,true);
                c.font='bold 56px Arial';
                if(c.measureText(b.title).width>1010-dx){
                    const chars=Array.from(b.title);
                    let split=Math.ceil(chars.length/2);
                    const space=chars.indexOf(' ',split-3);
                    if(space>0&&space<split+5)split=space;
                    fit(chars.slice(0,split).join(''),224+dx,y-27,45,fg,789-dx);
                    fit(chars.slice(split).join('').trim(),224+dx,y+22,45,fg,789-dx);
                }else fit(b.title,224+dx,y-2,56,fg,789-dx);
                fit(b.author,225+dx,y+70,36+grow*5,fg,565-dx,'normal');
                const tag=again?(b.prior+b.times)+' reads':b.rating?'★ '+b.rating+'/5':'';
                text(tag,1012,y+70,36,accent,203,'bold','right');
            });
        }
    }
    return {draw,months,palettes};
})();
