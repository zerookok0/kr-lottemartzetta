#!/usr/bin/env node
/**
 * gen-info.mjs — 生成静态页：약관/정책 8 页 + 계정 + 배송안내 + 404
 * 输出到 site/（build 时原样复制到 dist）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');

const CO = {
  name: '롯데쇼핑(주)롯데마트사업본부',
  ceo: '정현석, 신동빈, 차우철, 임재철',
  addr: '서울특별시 송파구 올림픽로 269 (신천동, 롯데캐슬골드 6층)',
  biz: '215-85-13569',
  mail: '제 3366호',
  tel: '1899-3000',
  email: 'lottemartzetta@lotte.net'
};

const UTM = `<script>
  (function(){
    var K=['utm_source','utm_medium','utm_campaign','utm_term','utm_content',
           'utm_id','fbclid','ttclid','gclid','adset_id','campaign_id',
           'sub1','sub2','sub3','sub4','sub5'];
    function grab(q){var o={},p=(q||'').replace(/^\\?/,'').split('&');for(var i=0;i<p.length;i++){
      var kv=p[i].split('=');if(kv.length<2)continue;try{var k=decodeURIComponent(kv[0]);
      if(K.indexOf(k)!==-1)o[k]=decodeURIComponent(kv.slice(1).join('='));}catch(e){}}return o;}
    function load(){try{return JSON.parse(sessionStorage.getItem('bp_utm')||'{}')}catch(e){return {}}}
    function save(o){try{sessionStorage.setItem('bp_utm',JSON.stringify(o))}catch(e){}
      try{var d=new Date();d.setTime(d.getTime()+7*864e5);
      document.cookie='bp_utm='+encodeURIComponent(JSON.stringify(o))+'; expires='+d.toUTCString()+'; path=/; SameSite=Lax';}catch(e){}}
    var cur=load(),add=false;
    var m=grab(location.search); for(var a in m){cur[a]=m[a];add=true}
    try{var n=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];
      if(n&&n.name){var mm=grab(n.name.split('?')[1]||'');for(var b in mm){cur[b]=mm[b];add=true}}}catch(e){}
    try{if(document.referrer){var mm2=grab((document.referrer.split('?')[1])||'');
      for(var c in mm2){if(!cur[c]){cur[c]=mm2[c];add=true}}}}catch(e){}
    if(add)save(cur);
    window.__BP_UTM__=cur;
  })();
  </script>`;

function page({ title, body, extraScript = '', pageName = 'info' }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <title>${title} | 롯데마트 제타</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#e42910">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  ${UTM}
  <link rel="stylesheet" href="/assets/base.css">
  <script src="/assets/config.js"></script>
  <script defer src="/assets/app.js"></script>
  <script defer src="/assets/pixel.js"></script>
  <script defer src="/assets/layout.js"></script>
  <script defer src="/assets/suggest.js"></script>
  ${extraScript}
</head>
<body data-page="${pageName}">
  <div class="skip-links"><a href="#main">본문 바로가기</a><a href="#footer">바닥글로 건너뛰기</a></div>
  <div data-zp-header></div>
  <div data-zp-drawer></div>

  <main id="main">
    <div class="container">
      <nav class="crumb" aria-label="Breadcrumb"><a href="/">홈</a><span class="sep">/</span><span class="cur">${title}</span></nav>
      <div class="page-head"><h1>${title}</h1></div>
      <div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:28px 30px;margin-bottom:40px">
        <div class="doc-body">
${body}
        </div>
      </div>
    </div>
  </main>

  <div data-zp-footer id="footer"></div>
  <div data-zp-mobilebar></div>
</body>
</html>`;
}

const company = `<table>
  <tr><th>상호</th><td>${CO.name}</td></tr>
  <tr><th>대표이사</th><td>${CO.ceo}</td></tr>
  <tr><th>사업자등록번호</th><td>${CO.biz}</td></tr>
  <tr><th>통신판매업 신고</th><td>${CO.mail}</td></tr>
  <tr><th>주소</th><td>${CO.addr}</td></tr>
  <tr><th>고객센터</th><td>${CO.tel} (유료) · ${CO.email}</td></tr>
</table>`;

const pages = {
  terms: {
    title: '이용약관',
    body: `<h2>제1조 (목적)</h2>
<p>본 약관은 ${CO.name}(이하 "회사")가 운영하는 롯데마트 제타(이하 "몰")에서 제공하는 전자상거래 관련 서비스의 이용과 관련하여 회사와 이용자의 권리·의무 및 책임사항을 규정함을 목적으로 합니다.</p>
<h2>제2조 (정의)</h2>
<ul>
<li>"몰"이란 회사가 재화 또는 용역을 이용자에게 제공하기 위하여 컴퓨터 등 정보통신설비를 이용하여 거래할 수 있도록 설정한 가상의 영업장을 말합니다.</li>
<li>"이용자"란 몰에 접속하여 본 약관에 따라 몰이 제공하는 서비스를 받는 회원 및 비회원을 말합니다.</li>
<li>"회원"이란 몰에 개인정보를 제공하여 회원등록을 한 자로서, 몰의 정보를 지속적으로 제공받으며 서비스를 계속적으로 이용할 수 있는 자를 말합니다.</li>
</ul>
<h2>제3조 (약관의 명시와 개정)</h2>
<p>회사는 본 약관의 내용과 상호, 영업소 소재지, 대표자의 성명, 사업자등록번호, 연락처 등을 이용자가 알 수 있도록 몰의 초기 서비스 화면에 게시합니다. 회사는 관련 법령을 위배하지 않는 범위에서 본 약관을 개정할 수 있습니다.</p>
<h2>제4조 (서비스의 제공 및 변경)</h2>
<ul>
<li>회사는 상품의 판매, 배송, 주문 확인, 배송지 예약, 매장 수령 등 전자상거래 서비스를 제공합니다.</li>
<li>상품의 품절 또는 기술적 사양의 변경 등의 경우에는 장차 체결되는 계약에 의해 제공할 상품의 내용을 변경할 수 있습니다.</li>
</ul>
<h2>제5조 (서비스의 중단)</h2>
<p>회사는 컴퓨터 등 정보통신설비의 보수점검·교체 및 고장, 통신의 두절 등의 사유가 발생한 경우에는 서비스의 제공을 일시적으로 중단할 수 있으며, 이로 인하여 이용자 또는 제3자가 입은 손해에 대하여 회사의 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.</p>
<h2>제6조 (회원가입)</h2>
<p>이용자는 몰이 정한 가입 양식에 따라 회원정보를 기입한 후 본 약관에 동의한다는 의사표시를 함으로써 회원가입을 신청합니다. 회사는 다음 각 호에 해당하는 신청에 대하여는 승낙을 하지 않거나 사후에 이용계약을 해지할 수 있습니다.</p>
<ul><li>가입신청자가 이전에 회원자격을 상실한 적이 있는 경우</li><li>허위 정보를 기재하거나 회사가 제시하는 내용을 기재하지 않은 경우</li><li>관련 법령에 위배되거나 사회의 안녕질서 및 미풍양속을 저해할 목적으로 신청한 경우</li></ul>
<h2>제7조 (계약의 성립)</h2>
<p>몰은 이용자의 구매신청에 대하여 다음 각 호에 해당하면 승낙하지 않을 수 있습니다. 신청 상품의 품절, 결제수단의 승인 거절, 기재 사항의 누락·오기 등이 해당합니다. 회사의 승낙이 이용자에게 도달한 시점에 계약이 성립합니다.</p>
<h2>제8조 (결제방법)</h2>
<p>몰에서 구매한 상품 대금의 결제는 신용카드(체크카드 포함), 간편결제, L.POINT 등 회사가 제공하는 방법으로 할 수 있습니다. 현금결제(COD)는 제공하지 않습니다.</p>
<h2>제9조 (배송 및 수령)</h2>
<ul>
<li>회사는 이용자가 주문한 상품을 새벽배송, 택배배송 또는 매장 수령 방식으로 제공합니다.</li>
<li>배송기간은 주문일로부터 1~2일 이내이며, 새벽배송은 주문 마감 시간(23:00) 이전 주문 시 다음 날 07:00 이전 도착을 원칙으로 합니다.</li>
<li>4만원 이상 구매 시 무료배송이며, 미만인 경우 3,000원의 배송비가 부과됩니다. 매장 수령은 수령비가 무료입니다.</li>
</ul>
<h2>제10조 (청약철회 및 환불)</h2>
<p>이용자는 상품을 수령한 날로부터 7일 이내에 청약철회를 할 수 있습니다. 다만 신선식품의 경우 수령 후 24시간 이내에 접수하여야 하며, 이용자의 책임 있는 사유로 상품이 멸실·훼손된 경우에는 청약철회가 제한될 수 있습니다.</p>
<h2>제11조 (개인정보보호)</h2>
<p>회사는 이용자의 개인정보를 관련 법령에 따라 보호하며, 개인정보의 수집·이용·제공에 관한 사항은 개인정보처리방침에 따릅니다.</p>
<h2>제12조 (분쟁해결)</h2>
<p>회사는 이용자가 제기하는 정당한 의견이나 불만을 반영하고 그 피해를 보상처리하기 위하여 고객센터를 운영합니다. 본 약관과 관련한 분쟁은 대한민국 법률을 준거법으로 합니다.</p>
<h2>부칙</h2>
<p>본 약관은 2026년 11월 1일부터 시행합니다.</p>
<h2>사업자 정보</h2>
${company}`
  },

  privacy: {
    title: '개인정보처리방침',
    body: `<p>${CO.name}(이하 "회사")는 이용자의 개인정보를 중요시하며, 「개인정보 보호법」 등 관련 법령을 준수하고 있습니다. 본 방침을 통하여 이용자가 제공하는 개인정보가 어떠한 용도와 방식으로 이용되고 있으며, 개인정보보호를 위해 어떠한 조치가 취해지고 있는지 알려드립니다.</p>
<h2>1. 수집하는 개인정보 항목</h2>
<table>
<tr><th>구분</th><th>수집 항목</th><th>수집 목적</th></tr>
<tr><td>회원가입</td><td>이름, 이메일, 휴대폰번호, 비밀번호</td><td>회원 식별, 서비스 제공</td></tr>
<tr><td>주문·결제</td><td>이름, 연락처, 주소, 주문내역, 결제수단 정보</td><td>상품 배송, 대금 결제, CS</td></tr>
<tr><td>매장 수령</td><td>수령 매장, 수령 시간, 주문번호</td><td>수령 확인</td></tr>
<tr><td>자동 수집</td><td>접속 IP, 쿠키, 방문 일시, 서비스 이용 기록</td><td>통계 분석, 서비스 개선</td></tr>
</table>
<h2>2. 개인정보의 수집 및 이용 목적</h2>
<ul>
<li>회원 관리: 회원제 서비스 이용에 따른 본인확인, 개인 식별, 불량회원의 부정이용 방지</li>
<li>서비스 제공: 상품 배송, 주문 확인, 배송지 예약, 매장 수령 안내</li>
<li>마케팅 활용: 신규 서비스 안내, 이벤트 정보 제공 (동의한 회원에 한함)</li>
</ul>
<h2>3. 개인정보의 보유 및 이용 기간</h2>
<p>회원 탈퇴 시 수집된 개인정보는 즉시 파기합니다. 다만 관련 법령에 따라 다음과 같이 보존합니다.</p>
<ul>
<li>계약 또는 청약철회 등에 관한 기록: 5년 (전자상거래법)</li>
<li>대금결제 및 재화 등의 공급에 관한 기록: 5년</li>
<li>소비자의 불만 또는 분쟁처리에 관한 기록: 3년</li>
<li>접속에 관한 기록: 3개월 (통신비밀보호법)</li>
</ul>
<h2>4. 개인정보의 제3자 제공</h2>
<p>회사는 이용자의 개인정보를 원칙적으로 외부에 제공하지 않습니다. 다만 배송 업무를 위하여 배송업체에 최소한의 정보(수령인 성명, 연락처, 주소)를 제공합니다.</p>
<h2>5. 개인정보 처리의 위탁</h2>
<table>
<tr><th>수탁자</th><th>위탁 업무</th></tr>
<tr><td>배송 대행사</td><td>상품 배송 및 배송 조회</td></tr>
<tr><td>결제대행사(PG)</td><td>신용카드 결제 승인 및 정산</td></tr>
<tr><td>고객상담 위탁사</td><td>고객 문의 응대</td></tr>
</table>
<h2>6. 이용자의 권리</h2>
<p>이용자는 언제든지 자신의 개인정보를 조회하거나 수정할 수 있으며, 수집·이용에 대한 동의를 철회할 수 있습니다. 권리 행사는 고객센터(${CO.tel}) 또는 이메일(${CO.email})로 요청하실 수 있습니다.</p>
<h2>7. 쿠키의 운용</h2>
<p>회사는 이용자에게 맞춤형 서비스를 제공하기 위해 쿠키를 사용합니다. 이용자는 브라우저 설정을 통해 쿠키 저장을 거부할 수 있으며, 이 경우 일부 서비스 이용에 제한이 있을 수 있습니다.</p>
<h2>8. 개인정보 보호책임자</h2>
<p>성명: 개인정보보호담당자 · 연락처: ${CO.tel} · 이메일: ${CO.email}</p>
<h2>9. 고지의 의무</h2>
<p>본 방침의 내용 추가·삭제 및 수정이 있을 시에는 개정 최소 7일 전부터 몰의 공지사항을 통해 고지합니다.</p>
<p>시행일: 2026년 11월 1일</p>
<h2>사업자 정보</h2>
${company}`
  },

  efinance: {
    title: '전자금융거래약관',
    body: `<h2>제1조 (목적)</h2>
<p>본 약관은 ${CO.name}(이하 "회사")가 제공하는 전자금융거래 서비스를 이용자가 이용함에 있어 회사와 이용자 사이의 전자금융거래에 관한 기본적인 사항을 정함을 목적으로 합니다.</p>
<h2>제2조 (용어의 정의)</h2>
<ul><li>"전자금융거래"라 함은 회사가 전자적 장치를 통하여 금융상품 및 서비스를 제공하고, 이용자가 회사의 종사자와 직접 대면하지 아니하고 전자적 장치를 통하여 거래하는 것을 말합니다.</li>
<li>"접근매체"라 함은 전자금융거래에 있어서 거래지시를 하거나 이용자 및 거래내용의 진실성과 정확성을 확보하기 위하여 사용되는 수단 또는 정보를 말합니다.</li></ul>
<h2>제3조 (거래내용의 확인)</h2>
<p>회사는 이용자와 미리 약정한 전자적 방법을 통하여 거래내용을 확인할 수 있도록 하며, 이용자의 요청이 있는 경우 서면으로 이를 제공합니다.</p>
<h2>제4조 (오류의 정정)</h2>
<p>이용자는 전자금융거래에 오류가 있음을 안 때에는 회사에 대하여 그 정정을 요구할 수 있으며, 회사는 정당한 사유가 없는 한 이를 즉시 조사·처리합니다.</p>
<h2>제5조 (회사의 안전성 확보 의무)</h2>
<p>회사는 전자금융거래가 안전하게 처리될 수 있도록 전자적 전송 및 정보보호를 위한 보안 프로그램을 설치·운영하며, 접근매체의 위조·변조를 방지하기 위한 조치를 취합니다.</p>
<h2>제6조 (이용자의 의무)</h2>
<ul><li>이용자는 접근매체를 제3자에게 대여·양도하거나 위조·변조하여서는 안 됩니다.</li>
<li>이용자는 비밀번호 등 접근매체의 정보를 누설하여서는 안 됩니다.</li></ul>
<h2>제7조 (책임)</h2>
<p>회사는 접근매체의 위조나 변조로 발생한 사고, 계약체결 또는 거래지시의 전자적 전송이나 처리 과정에서 발생한 사고로 인하여 이용자에게 손해가 발생한 경우 그 손해를 배상합니다. 다만 이용자의 고의 또는 중대한 과실로 인한 경우에는 그러하지 아니합니다.</p>
<h2>제8조 (분쟁처리 및 분쟁조정)</h2>
<p>이용자는 회사의 고객센터(${CO.tel})에 전자금융거래의 오류 정정 또는 손해 배상 등을 요구할 수 있습니다. 이와 별도로 금융감독원 및 한국소비자원에 분쟁조정을 신청할 수 있습니다.</p>
<p>시행일: 2026년 11월 1일</p>
<h2>사업자 정보</h2>
${company}`
  },

  youth: {
    title: '청소년보호정책',
    body: `<h2>1. 목적</h2>
<p>${CO.name}는 청소년이 건전하고 안전한 온라인 쇼핑 환경에서 서비스를 이용할 수 있도록 청소년 보호 정책을 수립·시행합니다.</p>
<h2>2. 청소년 유해 상품의 판매 제한</h2>
<ul>
<li>주류, 담배, 성인용품 등 청소년에게 유해한 상품은 판매하지 않으며 관련 상품 카테고리 자체를 운영하지 않습니다.</li>
<li>연령 제한 상품은 상품 상세 페이지에 만 19세 미만 구매 불가 문구를 표시하고, 결제 단계에서 본인인증을 요구합니다.</li>
</ul>
<h2>3. 청소년 유해 정보로부터의 보호</h2>
<p>회사는 청소년이 유해한 정보에 접근하지 못하도록 모니터링을 실시하며, 유해 정보를 발견한 경우 즉시 게시 중단 및 관련 조치를 취합니다.</p>
<h2>4. 청소년 보호책임자</h2>
<table>
<tr><th>구분</th><th>내용</th></tr>
<tr><td>책임자</td><td>롯데마트사업본부 청소년보호담당</td></tr>
<tr><td>연락처</td><td>${CO.tel}</td></tr>
<tr><td>이메일</td><td>${CO.email}</td></tr>
</table>
<h2>5. 피해 구제</h2>
<p>청소년이 유해 환경에 노출되었거나 피해를 입은 경우 고객센터로 신고하시면 신속히 처리합니다. 필요 시 수사기관 및 청소년 보호 기관에 협조합니다.</p>
<h2>6. 고지</h2>
<p>본 정책은 2026년 11월 1일부터 시행합니다.</p>
<h2>사업자 정보</h2>
${company}`
  },

  shipping: {
    title: '배송 안내',
    body: `<h2>새벽배송</h2>
<table>
<tr><th>주문 마감</th><td>매일 23:00</td></tr>
<tr><th>도착 시간</th><td>다음 날 07:00 이전</td></tr>
<tr><th>배송 지역</th><td>서울·수도권 일부 지역 (주소 입력 시 배송 가능 여부 확인)</td></tr>
<tr><th>배송비</th><td>4만원 이상 무료 / 미만 3,000원</td></tr>
</table>
<h2>택배배송</h2>
<ul><li>주문 후 1~2일 이내 도착 (일부 상품 제외)</li><li>제주 및 도서산간 지역은 추가 배송비가 발생할 수 있습니다.</li></ul>
<h2>매장 수령</h2>
<table>
<tr><th>준비 시간</th><td>주문 후 약 2시간</td></tr>
<tr><th>수령 장소</th><td>제타플렉스 잠실점 외 6개 매장 선택 가능</td></tr>
<tr><th>수령 비용</th><td>무료</td></tr>
<tr><th>수령 방법</th><td>수령 데스크에서 주문번호 또는 바코드 제시</td></tr>
</table>
<h2>배송 조회</h2>
<p>마이제타 &gt; 주문 내역에서 실시간 배송 상태를 확인하실 수 있습니다. 문의는 고객센터 ${CO.tel}(유료)로 연락해 주세요.</p>
<h2>사업자 정보</h2>
${company}`
  },

  exchange: {
    title: '교환·환불 안내',
    body: `<h2>청약철회 기간</h2>
<ul>
<li>일반 상품: 수령일로부터 7일 이내</li>
<li>신선식품: 수령 후 24시간 이내 접수</li>
<li>냉동·냉장 상품: 수령 후 24시간 이내 (해동·변질 시 제한)</li>
</ul>
<h2>교환·환불이 가능한 경우</h2>
<ul>
<li>상품이 표시·광고 내용과 다르거나 계약 내용과 다르게 이행된 경우</li>
<li>배송 중 파손·변질된 경우</li>
<li>유통기한이 임박했거나 경과한 상품을 받은 경우</li>
</ul>
<h2>교환·환불이 제한되는 경우</h2>
<ul>
<li>이용자의 책임 있는 사유로 상품이 멸실·훼손된 경우</li>
<li>이용자의 사용 또는 일부 소비로 상품의 가치가 현저히 감소한 경우</li>
<li>시간이 지나 재판매가 곤란한 신선식품(단, 상품 하자의 경우 예외)</li>
</ul>
<h2>신청 방법</h2>
<ol>
<li>마이제타 &gt; 주문 내역에서 해당 주문 선택</li>
<li>교환·환불 사유 선택 후 상품 사진 첨부</li>
<li>접수 후 1~2일 내 처리 결과 안내</li>
</ol>
<h2>환불 기간</h2>
<p>카드 결제 취소는 영업일 기준 3~5일 소요되며, 카드사 정책에 따라 달라질 수 있습니다.</p>
<h2>사업자 정보</h2>
${company}`
  },

  faq: {
    title: '자주 묻는 질문',
    body: `<h3>Q. 새벽배송은 언제 주문해야 하나요?</h3>
<p>매일 23:00 이전 주문 시 다음 날 07:00 이전에 도착합니다. 주문 마감 이후에는 모레 새벽 배송으로 자동 전환됩니다.</p>
<h3>Q. 매장 수령은 어떻게 하나요?</h3>
<p>주문서에서 수령 방법을 '매장 수령'으로 선택하고 매장과 시간을 지정하시면, 약 2시간 후 수령 가능 상태로 알림이 발송됩니다. 매장 수령 데스크에서 주문번호를 제시해 주세요.</p>
<h3>Q. 배송비는 얼마인가요?</h3>
<p>4만원 이상 구매 시 무료이며, 4만원 미만은 3,000원입니다. 매장 수령은 수령비가 무료입니다.</p>
<h3>Q. 결제 수단은 무엇이 있나요?</h3>
<p>신용카드·체크카드 결제를 지원합니다. 현금결제(COD)는 운영하지 않습니다.</p>
<h3>Q. 주문 취소는 어떻게 하나요?</h3>
<p>배송 준비 전이라면 마이제타 &gt; 주문 내역에서 직접 취소할 수 있습니다. 이미 준비가 시작된 경우 고객센터(${CO.tel})로 연락해 주세요.</p>
<h3>Q. 신선식품 교환·환불 기준은?</h3>
<p>수령 후 24시간 이내에 사진과 함께 접수해 주시면 교환 또는 환불이 가능합니다.</p>
<h3>Q. L.POINT 적립은 언제 되나요?</h3>
<p>배송 완료 또는 매장 수령 완료 후 익일 적립됩니다.</p>
<h3>Q. 회원 탈퇴는 어떻게 하나요?</h3>
<p>마이제타 &gt; 회원정보에서 탈퇴하실 수 있으며, 탈퇴 시 개인정보는 즉시 파기됩니다.</p>
<h2>사업자 정보</h2>
${company}`
  },

  about: {
    title: '회사 소개',
    body: `<h2>롯데마트 제타</h2>
<p>롯데마트 제타는 신선식품을 중심으로 한 온라인 장보기 몰입니다. 오늘 주문하고 내일 새벽에 받는 새벽배송과, 집 근처 매장에서 바로 받아볼 수 있는 매장 수령 서비스를 함께 제공합니다.</p>
<h2>이런 점이 달라요</h2>
<ul>
<li><b>신선함</b> — 산지에서 빠르게 입고되는 신선식품을 매일 검수합니다.</li>
<li><b>속도</b> — 새벽배송과 2시간 내 매장 수령으로 원하는 시간에 받아보세요.</li>
<li><b>가격</b> — 오프라인 매장과 동일한 가격, 행사 상품은 그대로 할인 적용됩니다.</li>
<li><b>혜택</b> — 제타패스 구독 시 무료배송, 구매 시 L.POINT 적립.</li>
</ul>
<h2>매장 안내</h2>
<table>
<tr><th>제타플렉스 잠실점</th><td>서울 송파구 올림픽로 240 · 10:00~23:00</td></tr>
<tr><th>롯데마트 월드타워점</th><td>서울 송파구 올림픽로 300 · 10:00~22:00</td></tr>
<tr><th>롯데마트 수원점</th><td>경기 수원시 권선구 세화로 134 · 10:00~23:00</td></tr>
<tr><th>롯데마트 인천연수점</th><td>인천 연수구 송도과학로 16 · 10:00~22:00</td></tr>
<tr><th>롯데마트 대전터미널점</th><td>대전 동구 동서대로 1689 · 10:00~23:00</td></tr>
<tr><th>롯데마트 부산광복점</th><td>부산 중구 중앙대로 2 · 10:00~22:00</td></tr>
<tr><th>롯데마트 울산점</th><td>울산 남구 삼산로 282 · 10:00~23:00</td></tr>
</table>
<h2>사업자 정보</h2>
${company}`
  },

  delivery: {
    title: '배송시간 예약',
    body: `<h2>원하는 시간에 받아보세요</h2>
<p>주문 시 배송 시간 또는 매장 수령 시간을 미리 예약할 수 있습니다. 예약한 시간에 맞춰 신선식품을 준비합니다.</p>
<h2>새벽배송 시간대</h2>
<table>
<tr><th>주문 마감</th><th>도착 시간대</th></tr>
<tr><td>오늘 23:00</td><td>내일 00:00 ~ 07:00</td></tr>
<tr><td>내일 23:00</td><td>모레 00:00 ~ 07:00</td></tr>
</table>
<h2>매장 수령 시간대</h2>
<table>
<tr><th>예약 시간</th><th>수령 가능</th></tr>
<tr><td>가능한 빨리</td><td>주문 후 약 2시간</td></tr>
<tr><td>18:00 ~ 20:00</td><td>당일</td></tr>
<tr><td>20:00 ~ 22:00</td><td>당일</td></tr>
<tr><td>10:00 ~ 12:00</td><td>익일</td></tr>
</table>
<h2>수령 매장</h2>
<p>제타플렉스 잠실점, 롯데마트 월드타워점, 수원점, 인천연수점, 대전터미널점, 부산광복점, 울산점에서 수령하실 수 있습니다.</p>
<h2>유의사항</h2>
<ul><li>예약 시간은 매장 사정에 따라 변경될 수 있으며, 변경 시 알림으로 안내드립니다.</li>
<li>수령 시간 이후 6시간이 지나면 자동 취소될 수 있습니다.</li></ul>
<h2>사업자 정보</h2>
${company}`
  }
};

/* ---------------- 写入 ---------------- */
let n = 0;
for (const [slug, p] of Object.entries(pages)) {
  const dir = path.join(SITE, 'info', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page({ title: p.title, body: p.body }), 'utf8');
  n++;
}

/* 계정页 */
fs.writeFileSync(path.join(SITE, 'account.html'), page({
  title: '마이제타',
  pageName: 'account',
  extraScript: '<script defer src="/assets/auth.js"></script>',
  body: '<div data-account></div>'
}), 'utf8');

/* 404 */
fs.writeFileSync(path.join(SITE, '404.html'), page({
  title: '페이지를 찾을 수 없습니다',
  pageName: '404',
  body: `<div style="text-align:center;padding:40px 0">
<h2 style="border:0;margin:0 0 10px">404</h2>
<p style="font-size:18px;color:#222;font-weight:700">요청하신 페이지를 찾을 수 없습니다.</p>
<p>주소가 정확한지 확인하시거나, 아래 버튼으로 이동해 주세요.</p>
<p style="margin-top:20px"><a class="btn btn-primary" href="/">홈으로</a> <a class="btn" href="/best">베스트 상품</a> <a class="btn" href="/info/faq">고객센터</a></p>
</div>`
}), 'utf8');

console.log('[info] 生成 ' + n + ' 个약관页 + account.html + 404.html');
