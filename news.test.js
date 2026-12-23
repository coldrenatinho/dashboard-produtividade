import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRss,decodeXml} from './refresh-news.mjs';
const source={source:'Kubernetes',host:'kubernetes.io'};
const now=new Date('2026-12-23T23:00:00Z');
test('extrai título, link, data; nunca descrição HTML',()=>{
 const xml='<rss><channel><item><title>Release &amp; Storage</title><link>https://kubernetes.io/blog/test</link><pubDate>Wed, 23 Dec 2026 10:00:00 GMT</pubDate><description>&lt;script&gt;x&lt;/script&gt;</description></item></channel></rss>';
 assert.deepEqual(parseRss(xml,source,now),[{title:'Release & Storage',source:'Kubernetes',url:'https://kubernetes.io/blog/test',at:'2026-12-23T10:00:00.000Z'}]);
});
test('não aceita links externos, javascript, HTTP ou datas futuras',()=>{
 const row=(link,date='Wed, 23 Dec 2026 10:00:00 GMT')=>'<item><title>Teste</title><link>'+link+'</link><pubDate>'+date+'</pubDate></item>';
 assert.deepEqual(parseRss('<rss>'+row('https://evil.example')+row('javascript:alert(1)')+row('http://kubernetes.io/blog')+row('https://kubernetes.io/blog/next','Fri, 25 Dec 2026 10:00:00 GMT')+'</rss>',source,now),[]);
 assert.throws(()=>parseRss('<html>Erro</html>',source,now));
 assert.equal(decodeXml('<![CDATA[A &amp; B]]>'),'A & B');
});

