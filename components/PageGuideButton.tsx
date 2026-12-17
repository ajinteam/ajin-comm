import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  InjectionOrderSubCategory,
  InvoiceSubCategory,
  NationalInvoiceSubCategory,
  OrderSubCategory,
  PurchaseOrderSubCategory,
  ShippingReportSubCategory,
  ViewState,
  VietnamSubCategory
} from '../types';

interface GuideItem {
  label: string;
  desc: string;
}

interface GuideSection {
  heading: string;
  items: GuideItem[];
}

interface GuideContent {
  title: string;
  subtitle: string;
  sections: GuideSection[];
}

interface PageGuideButtonProps {
  currentView: ViewState;
  userInitials: string;
  englishMode?: boolean;
}

function getGuideContent(view: ViewState, isKo: boolean): GuideContent {
  switch (view.type) {
    case 'DASHBOARD':
      return isKo
        ? {
            title: '대시보드 (홈)',
            subtitle: '결재 현황 및 주요 알림 요약',
            sections: [
              {
                heading: '결재 대기 및 빠른 이동',
                items: [
                  { label: '내 결재 대기 문서', desc: '로그인한 사용자 차례의 결재 대기 문서를 클릭하면 해당 결재 화면으로 바로 이동합니다.' },
                  { label: '부서별 현황 카드', desc: '최근 문서 진행 상태를 한눈에 확인하며, 완료된 문서는 10일 후 보관함으로 자동 정리됩니다.' },
                  { label: '결재반송 문서', desc: '결재반송 문서는 재사용을 하지 않으면 7일후 자동으로 휴지통으로 이동되어 7일 후 삭제됩니다.' }
                ]
              },
              {
                heading: '공지 및 요청사항',
                items: [
                  { label: '공지 등록·수정', desc: '공지/요청사항 영역에서 새 공지를 작성하거나 본인·마스터 권한으로 내용을 수정·삭제할 수 있습니다.' }
                ]
              }
            ]
          }
        : {
            title: 'Dashboard (Home)',
            subtitle: 'Approval queue & operational overview',
            sections: [
              {
                heading: 'Pending Approvals & Navigation',
                items: [
                  { label: 'My Pending Approvals', desc: 'Clicking a document pending the logged-in user approval redirects directly to the corresponding approval screen..' },
                  { label: 'Status Summary Cards', desc: 'Monitor active documents by category. Completed documents auto-archive after 10 days.' },
                  { label: 'Rejected Documents', desc: 'Rejected documents that are not reused move to Trash automatically after 7 days and are permanently deleted 7 days later.' }
                ]
              },
              {
                heading: 'Notices & Requests',
                items: [
                  { label: 'Announcements', desc: 'Post, edit, or delete team announcements and requests directly from the dashboard notice section.' }
                ]
              }
            ]
          };

    case 'ORDER': {
      const sub = view.sub;
      const isCreateOrRejected = sub === OrderSubCategory.CREATE || sub === OrderSubCategory.REJECTED;
      return isKo
        ? {
            title: `주문서 — ${sub}`,
            subtitle: isCreateOrRejected ? '작성 · 셀 편집 · 결재선 PASS 설정' : '결재 처리 및 완료 문서 조회',
            sections: [
              {
                heading: '표 행 편집 및 결재선 기능',
                items: [
                  { label: '관리 (+/-)', desc: '우측 관리 열의 + 버튼은 바로 아래 행 추가, - 버튼은 해당 행을 삭제합니다.' },
                  { label: '주문 주체', desc: '주문주체는 제품을 구매하는 쪽을 말하며, 사용처는 제품을 실 사용하는 쪽을 표현합니다.' },
                  { label: '서울 구매주체 PASS', desc: '구매주체를 [서울]로 선택하면 과장·법인장 결재란에 연한 PASS가 표시됩니다. 작성자 구분 없이 클릭할 때마다 진한 PASS(생략) ↔ 비활성이 반복 전환됩니다.' },
                  { label: '반송 건 수정', desc: '결재반송 문서는 수정 후 재요청할 수 있으며 변경된 셀이 구분 표시됩니다.' }
                ]
              },
              {
                heading: '셀 도구 및 단축키 (임시·진행 문서 포함)',
                items: [
                  { label: '드래그 선택 → 병합/해제', desc: '마우스로 여러 셀을 드래그해 상단 셀 도구의 병합·병합해제 또는 F4 키로 셀을 합치거나 나눕니다.' },
                  { label: '실선 / 점선 / 선없음 (외측·내측)', desc: '선 종류(실선 등)를 고른 뒤 [외측]은 선택 영역 바깥 테두리만, [내측]은 내부 격자선에만 적용합니다.' },
                  { label: '글자 삭제 (Del)', desc: '입력 칸 안에서 커서 위치의 뒷글자 1개씩 지울 때는 Del이 한 글자씩 작동하며, 여러 셀을 드래그 선택 후 Del을 누르면 일괄 삭제됩니다.' }
                ]
              }
            ]
          }
        : {
            title: `Purchase Order (Internal) — ${sub}`,
            subtitle: isCreateOrRejected ? 'Drafting, cell tools & Seoul PASS routing' : 'Approval review & completed records',
            sections: [
              {
                heading: 'Row Controls & Seoul PASS Routing',
                items: [
                  { label: 'Manage (+/-)', desc: 'Use + in the Manage column to insert a row below, or - to remove that row.' },
                  { label: 'Order Entity & End User', desc: 'The Order Entity refers to the purchasing party, and the End User (Usage) indicates the party actually using the product.' },
                  { label: 'Seoul PASS Toggle', desc: 'When Location is Seoul, faint PASS marks appear on Manager and Plant Director boxes. Any drafter can click either box repeatedly to toggle active PASS (skip) on/off.' },
                  { label: 'Rejected Resubmission', desc: 'Edit returned orders and resubmit; modified fields are highlighted for reviewers.' }
                ]
              },
              {
                heading: 'Cell Tools & Shortcuts',
                items: [
                  { label: 'Drag → Merge / Unmerge', desc: 'Drag across cells and click Merge/Unmerge (or press F4) in drafting, temporary, or pre-final views.' },
                  { label: 'Borders (Solid · Outer / Inner)', desc: 'Pick Solid/Dashed/None, then click [Outer] for perimeter borders or [Inner] for interior grid lines.' },
                  { label: 'Delete Key (Del)', desc: 'Inside an active cell, Del deletes one character forward. Drag-select multiple cells and press Del to clear all selected cells.' }
                ]
              }
            ]
          };
    }

    case 'INVOICE':
      return isKo
        ? {
            title: `송장 — ${view.sub}`,
            subtitle: '송장 작성 · 임시저장 재편집 · 수량확인',
            sections: [
              {
                heading: '작성 및 임시저장 재편집',
                items: [
                  { label: '관리 (+/-) 행 편집', desc: '송장 작성 및 [송장임시] 문서를 다시 열었을 때도 행 추가(+)·삭제(-)가 가능합니다.' },
                  { label: '셀 병합 · 테두리 · 정렬', desc: '임시저장 문서를 다시 연 상태에서도 셀을 드래그해 병합/해제, 좌·중·우 정렬, 실선/점선(외측·내측) 적용 및 실행취소(Ctrl+Z)가 작동합니다.' },
                  { label: 'Del 키 동작', desc: '입력 칸 내부에서 Del 키는 커서 뒤 글자 1개씩 삭제하며, 다중 셀 드래그 선택 시에는 선택 셀 내용을 한 번에 비웁니다.' },
                  { label: '완료 송장 문서 편집', desc: '완료된 송장문서에서 상단 수정 버튼을 눌러 편집, 저장할 수 있습니다.' }
                ]
              },
              {
                heading: '완료 송장 수량 확인',
                items: [
                  { label: '수량 확인 완료', desc: '서울·대천·베트남 완료 송장에서 상단 수량 확인 완료로 각 수신처 보관으로 이동 처리할 수 있습니다.' }
                ]
              }
            ]
          }
        : {
            title: `Delivery Invoice — ${view.sub}`,
            subtitle: 'Drafting, temporary re-editing & receipt confirmation',
            sections: [
              {
                heading: 'Drafting & Reopened Temporary Invoices',
                items: [
                  { label: 'Row Manage (+/-)', desc: 'Add (+) or delete (-) rows in both new drafts and reopened temporary invoices.' },
                  { label: 'Merge, Borders & Align', desc: 'Cell drag-selection, Merge/Unmerge, alignment, Outer/Inner borders, and Undo remain fully active on reopened temporary documents.' },
                  { label: 'Del Key Behavior', desc: 'Deletes one character forward when editing inside a cell; clears all selected cells when multiple cells are dragged.' },
                  { label: 'Edit Completed Invoices', desc: 'In a completed invoice document, click the Edit button at the top to make changes and save.' }
                ]
              },
              {
                heading: 'Completed Receipt Stamps',
                items: [
                  { label: 'Quantity Confirmation', desc: 'Stamp individual line receipts or batch-confirm completed invoices per destination (Seoul / Daecheon / Vietnam).' }
                ]
              }
            ]
          };

    case 'NATIONAL_INVOICE': {
      const subStr = String(view.sub || '');
      const isPackingLabel =
        subStr === NationalInvoiceSubCategory.PACKING_LABEL ||
        subStr === '패킹라벨' ||
        subStr === 'PACKING_LABEL';

      if (isPackingLabel) {
        return isKo
          ? {
              title: '패킹 라벨 (Packing Label)',
              subtitle: '인보이스 연동 · MADE 자동판별 · 일괄/개별 수정 및 인쇄',
              sections: [
                {
                  heading: '라벨 생성 및 MADE 자동 설정',
                  items: [
                    { label: '인보이스에서 불러오기 / + 직접 작성', desc: '국제인보이스 패킹리스트를 불러와 카톤별 라벨을 자동 생성하거나 직접 카톤을 추가할 수 있습니다.' },
                    { label: '직접 입력과 출력', desc: '패킹 라벨을 직접 입력 후 출력하여 사용할 수 있습니다.' },
                    { label: '수신처별 MADE 자동 판별', desc: '불러온 국제인보이스의 수신(CONSIGNEE)이 AJINPRECISION이면 MADE VIETNAM, AJIN TRAIN VINA이면 MADE KOREA로 자동 설정됩니다.' }
                  ]
                },
                {
                  heading: '일괄 수정 · 개별 수정 · 인쇄',
                  items: [
                    { label: '체크박스 + 일괄 수정 바', desc: '수정할 카톤들을 체크한 뒤 상단 일괄 수정 바에서 MODEL, MADE, 규격(4칸/2칸), 단위(PCS/SET/EA 등), 인쇄 매수를 선택 항목에 한 번에 적용합니다.' },
                    { label: '개별 카톤 수정', desc: '각 카톤 카드 내부에서 카톤번호, MODEL, 품명·수량(+ 품목 추가), MADE, 규격, 매수를 개별로 수정할 수 있습니다.' },
                    { label: '2칸 / 4칸 인쇄', desc: '카톤당 품목이 3개 이상이면 자동으로 2칸 대형 라벨로 전환되며 수동 전환 및 미리보기·인쇄를 지원합니다.' }
                  ]
                }
              ]
            }
          : {
              title: 'Packing Label',
              subtitle: 'Invoice import · Auto MADE · Bulk & individual editing',
              sections: [
                {
                  heading: 'Creating Labels & Auto MADE',
                  items: [
                    { label: 'Load from Invoice / + New', desc: 'Import cartons directly from an International Invoice Packing List or build labels manually.' },
                    { label: 'Direct Input & Print', desc: 'You can enter packing label details manually and print them directly.' },
                    { label: 'Consignee-Based MADE', desc: 'When importing an invoice, Consignee AJINPRECISION sets MADE VIETNAM automatically, while AJIN TRAIN VINA sets MADE KOREA.' }
                  ]
                },
                {
                  heading: 'Bulk Edit · Individual Edit · Print',
                  items: [
                    { label: 'Checkbox + Bulk Edit Bar', desc: 'Select target cartons with checkboxes, then use the Bulk Edit bar to apply MODEL, MADE, Layout (4-UP/2-UP), Unit, or Copies across all selected boxes at once.' },
                    { label: 'Individual Box Edit', desc: 'Edit Carton No., MODEL, line items (+ add mixed item), MADE, layout, and copy count inside any individual box card.' },
                    { label: '4-UP / 2-UP Printing', desc: 'Boxes with 3+ items auto-switch to 2-UP layout; adjust copies and print directly via Print Preview.' }
                  ]
                }
              ]
            };
      }

      return isKo
        ? {
            title: `국제인보이스 — ${subStr === NationalInvoiceSubCategory.TEMPORARY || subStr === '임시저장' ? '임시저장' : subStr === NationalInvoiceSubCategory.COMPLETED || subStr === '작성완료' ? '작성완료' : '인보이스 작성'}`,
            subtitle: '보관함 관리 · 인보이스/패킹리스트 동기화 · 검색',
            sections: [
              {
                heading: '작성 · 보관함 · 품목 구성',
                items: [
                  { label: '문서 타입 및 통화', desc: '상단에서 COMMERCIAL / NON-COMMERCIAL / SAMPLE / PROFORMA 타입과 USD·EUR·KRW·JPY·VND 통화를 전환합니다.' },
                  { label: '보관함 관리 / 보관함에서 선택', desc: '자주 쓰는 Shipper(발송처)·Consignee(수신처)·Signature(서명)를 등록·수정해 두고 클릭 한 번으로 문서 헤더에 채웁니다.' },
                  { label: '품목 추가 · 구분 추가 · 소계 추가', desc: '체크 또는 커서로 선택한 행 바로 아래에 [품목 추가], [구분(Header) 추가], [소계(Total) 추가]를 삽입합니다. 인보이스와 패킹리스트에 함께 반영됩니다.' },
                  { label: '트래킹번호, 리마크 삭제', desc: '트래킹번호, 리마크 내용 칸을 화면의 우측 X 표로 제거 또는 삽입할 수 있습니다.' },
                  { label: '글자 굵기', desc: '문서 입력란 우측의 "B" 를 클릭하면 해당 행의 글자를 굵게 표시합니다.' },
                  { label: '수량 단위 선택', desc: '수량의 단위(PCS)를 클릭하면 다양한 단위를 표시할 수 있습니다.' },
                  { label: '패킹리스트 포장 단위 선택', desc: '패킹리스트에서 포장단위 CNT와 PLT을 선택할 수 있습니다.' }
                ]
              },
              {
                heading: '동기화 · 라벨 · 완료목록 · 5일 알림',
                items: [
                  { label: '인보이스 데이터로 동기화', desc: 'Packing List 탭에서 인보이스의 품목·수량 변경분이나 전체 행을 패킹리스트로 즉시 동기화합니다.' },
                  { label: '패킹 라벨 연동', desc: '저장된 문서에서 바로 패킹 라벨 화면으로 넘겨 박스별 라벨을 출력할 수 있습니다.' },
                  { label: '완료 목록 검색 (#도번)', desc: '완료함에서 인보이스 번호, 품명, 모델명뿐 아니라 #도번(예: #1234) 형식으로 도번이 포함된 문서를 빠르게 찾을 수 있으며 페이지 번호가 유지됩니다.' },
                  { label: '5일 경과 임시저장 알림', desc: '임시저장 상태로 5일 이상 지난 문서는 마지막 작성자에게 로그인/홈 화면에서 팝업으로 안내됩니다.' }
                ]
              }
            ]
          }
        : {
            title: 'International Invoice & Packing List',
            subtitle: 'Entity Vault · Row Builders · PL Sync · Search',
            sections: [
              {
                heading: 'Header Vault & Table Builders',
                items: [
                  { label: 'Type & Currency', desc: 'Switch between COMMERCIAL / NON-COMMERCIAL / SAMPLE / PROFORMA and USD, EUR, KRW, JPY, or VND at the top.' },
                  { label: 'Manage Vault / Select from Vault', desc: 'Save and reuse Shipper, Consignee, and Signature profiles to populate invoice headers in one click.' },
                  { label: 'Add Item / Header / Subtotal', desc: 'Insert Item rows, section Header dividers, or Subtotal rows directly below the selected row across Invoice and Packing List.' },
                  { label: 'Remove/Insert Tracking No. & Remarks', desc: 'Remove or re-insert the Tracking No. and Remarks rows using the X button on the right side of the screen.' },
                  { label: 'Bold Row Text', desc: 'Click the "B" button on the right side of a row input to toggle bold text for that row.' },
                  { label: 'Select Quantity Unit', desc: 'Click the quantity unit (PCS) to choose from various available units.' },
                  { label: 'Packing List Package Unit', desc: 'In the Packing List, switch the package unit between CNT and PLT.' }
                ]
              },
              {
                heading: 'Sync, Labels, Search & 5-Day Alert',
                items: [
                  { label: 'Sync with Invoice Data', desc: 'In the Packing List tab, synchronize updated quantities or full rows from the Commercial Invoice immediately.' },
                  { label: 'Packing Labels', desc: 'Generate 4-UP or 2-UP carton labels directly from saved invoices.' },
                  { label: 'Completed Search (#DrawingNo)', desc: 'Search completed invoices by Invoice No., Item, Model, or #DrawingNo while preserving your current page position.' },
                  { label: '5-Day Stale Draft Prompt', desc: 'Temporary drafts untouched for 5+ days trigger an action modal (Open / Complete / Keep Draft / Delete) for the last editor.' }
                ]
              }
            ]
          };
    }

    case 'SHIPPING_REPORT':
      return isKo
        ? {
            title: `출하보고서 — ${view.sub === ShippingReportSubCategory.TEMPORARY ? '임시저장' : view.sub === ShippingReportSubCategory.COMPLETED ? '작성완료' : '보고서 작성'}`,
            subtitle: '사진 넣기 · 품번 자동완성 · 수정이력 관리',
            sections: [
              {
                heading: '입력 및 사진 첨부',
                items: [
                  { label: '사진 넣기 (업로드 / 붙여넣기)', desc: '이미지 셀의 [사진 넣기] 클릭으로 파일을 선택하거나, 이미지 영역 클릭 후 Ctrl+V로 캡처 이미지를 바로 붙여넣습니다.' },
                  { label: '이미지 붙여넣기', desc: '이미지 크기를 제품에 맞게 캡쳐해서 붙여 넣어야 엑셀에서 크기에 맞게 볼수 있습니다.' },
                  { label: '이미지 축소', desc: '붙여넣기한 이미지를 선택하여 부품크기에 맞게 이미지를 축소할 수 있습니다.' },
                  { label: '품번(Item No) 자동입력', desc: '품번을 3자리 이상 입력하면 기존 완료 출하보고서·사출데이터에서 품명·HS코드·사진·규격 정보를 자동으로 불러옵니다.' },
                  { label: '엑셀 붙여넣기 & 행 추가', desc: '표 셀에 엑셀 복사 내용을 붙여넣어 여러 행을 빠르게 입력할 수 있습니다.' }
                ]
              },
              {
                heading: '수정이력 및 5일 알림',
                items: [
                  { label: '출하보고서 수정', desc: '완료된 출하보고서를 수정 후 저장할 수 있습니다.' },
                  { label: '완료 문서 변경이력', desc: '작성완료된 보고서를 수정 저장하면 어느 셀을 누가 언제 바꿨는지 변경이력(이전 값 포함)이 자동 기록됩니다.' },
                  { label: '5일 경과 임시저장 알림', desc: '임시저장 보고서가 5일 이상 경과하면 마지막 수정자에게 완료/유지/삭제 선택 팝업이 표시됩니다.' }
                ]
              }
            ]
          }
        : {
            title: 'Shipping Report',
            subtitle: 'Image Upload/Paste · Item Auto-fill · Revision History',
            sections: [
              {
                heading: 'Data Entry & Photos',
                items: [
                  { label: 'Insert Photo (Upload / Paste)', desc: 'Click the photo button in the Image cell to upload a file, or focus the cell and press Ctrl+V to paste a clipboard image.' },
                  { label: 'Image Capture Size', desc: 'Capture and paste images sized proportionally to the product so they display accurately in Excel exports.' },
                  { label: 'Resize Pasted Image', desc: 'Click a pasted image and adjust its scale to match the actual part size.' },
                  { label: 'Item No Auto-fill', desc: 'Entering 3+ characters in Item No auto-populates Item Name, HS Code, Size, and Image from prior completed reports and injection records.' },
                  { label: 'Excel Paste', desc: 'Paste multi-row tabular data directly into cells for fast batch entry.' }
                ]
              },
              {
                heading: 'Revision Audit & 5-Day Alert',
                items: [
                  { label: 'Edit Completed Report', desc: 'You can edit and re-save completed shipping reports.' },
                  { label: 'Cell Revision Log', desc: 'Editing a completed report automatically logs per-cell previous values, editor initials, and timestamp.' },
                  { label: '5-Day Stale Draft Alert', desc: 'Drafts pending for 5+ days prompt the last editor to open, finalize, keep as draft, or delete.' }
                ]
              }
            ]
          };

    case 'PURCHASE': {
      const sub = view.sub;
      return isKo
        ? {
            title: `발주서 — ${sub}`,
            subtitle: '메탈 도번 자동불러오기 · Alt+클릭 도면첨부 · 셀도구',
            sections: [
              {
                heading: '메탈발주서 & 도면 첨부',
                items: [
                  { label: '국내 메탈발주서(PO3) 도번 자동불러오기', desc: '국내 메탈발주서에서 도번을 입력하면 가장 최근 메탈발주서의 품명·규격·단가 3가지를 자동으로 불러옵니다.' },
                  { label: 'Alt + 클릭 첨부파일(도면)', desc: '품명 셀을 Alt + 클릭하면 파일관리함에 업로드된 PDF 도면 파일을 해당 행에 연결하거나 바로 미리볼 수 있습니다.' },
                  { label: '수신처별 보관함 & 메모', desc: '결재완료된 발주서는 수신처별로 분류 보관되며, 작성자·마스터는 발주 후 변경사항 메모를 기록할 수 있습니다.' },
                  { label: '보관된 문서 불러오기', desc: '수신함에 보관된 문서를 열람해서 복사하기로 문서를 불러와 편집할 수 있습니다.' }
                ]
              },
              {
                heading: '표 편집 및 단축키',
                items: [
                  { label: '금액란 입력방법', desc: '단가입력에 0을 기입하면 금액란에 직접 입력할 수 있습니다.' },
                  { label: '행 추가/삭제 · 열 숨김', desc: '우측 관리 열의 +/- 버튼으로 행을 추가·삭제하고, 굵게·정렬·병합(F4)·실선(외측/내측) 도구를 사용합니다.' },
                  { label: 'Del 키 동작', desc: '입력 칸 안에서는 커서 뒤 글자 1개씩 삭제되며, 여러 셀을 드래그 선택 후 Del을 누르면 일괄 비워집니다.' }
                ]
              }
            ]
          }
        : {
            title: `External Purchase Order — ${sub}`,
            subtitle: 'Metal Drawing Lookup · Alt+Click PDF Link · Cell Tools',
            sections: [
              {
                heading: 'Metal PO Lookup & Drawing Links',
                items: [
                  { label: 'Domestic Metal PO (PO3) Auto-Fill', desc: 'Entering a Drawing No. in Domestic Metal PO automatically pulls the latest Item Name, Spec, and Unit Price from prior orders.' },
                  { label: 'Alt + Click File Attachment', desc: 'Hold Alt and click an Item cell to link or preview PDF drawings stored in File Management.' },
                  { label: 'Vendor Archive & Memo', desc: 'Approved POs are grouped by vendor; authors and Master can record post-order change memos.' },
                  { label: 'Load Archived Document', desc: 'Open a document stored in the Inbox and click Copy to load it for editing.' }
                ]
              },
              {
                heading: 'Table Tools & Shortcuts',
                items: [
                  { label: 'Manual Amount Input', desc: 'Enter 0 in Unit Price to unlock and type directly into the Amount field.' },
                  { label: 'Merge (F4) · Bold · Borders', desc: 'Drag cells to merge/unmerge, align, toggle bold, or apply Solid/Dashed borders to Outer or Inner edges.' },
                  { label: 'Del Key', desc: 'Removes one character forward inside a focused input; clears all cells when multiple cells are dragged.' }
                ]
              }
            ]
          };
    }

    case 'INJECTION_ORDER_MAIN':
      return isKo
        ? {
            title: `사출발주서 — ${view.sub}`,
            subtitle: '사출 발주 작성 · 수신함 · 결재 진행',
            sections: [
              {
                heading: '주요 사용법',
                items: [
                  { label: '불러오기', desc: 'AJ사출발주에 저장된 내용을 업체별 불러올때 사용합니다.' },
                  { label: '임시저장 편집', desc: '불러온 내용은 사출임시로 저장하여 편집 후 작성완료 할 수 있습니다.' },
                  { label: '엑셀 업로드', desc: 'PC에서 폼에 맞게 작성하여 저장된 엑셀문서를 업로드하여 결재 요청합니다.' },
                  { label: '원본 문서 편집', desc: '문서의 편집은 원본 엑셀문서에서 해야합니다.' },
                  { label: '작성 및 자동 계산', desc: '발주수량·단가 입력 시 금액이 자동 계산되며, + / - 버튼으로 품목 행을 추가·삭제합니다.' },
                  { label: 'Alt + 클릭 도면 연결', desc: '품명 셀에서 Alt + 클릭으로 파일관리 PDF 도면을 연결할 수 있습니다.' },
                  { label: '수신함 / 수신처별 분류', desc: '결재완료 후 AJ사출발주 및 사출 수신함에서 수신처별로 발주 내역을 조회·인쇄합니다.' }
                ]
              }
            ]
          }
        : {
            title: `Injection Order — ${view.sub}`,
            subtitle: 'Injection PO drafting, inbox & approvals',
            sections: [
              {
                heading: 'Key Features',
                items: [
                  { label: 'Load Saved Orders', desc: 'Used to load orders saved in AJ Injection Orders grouped by vendor.' },
                  { label: 'Edit in Temporary Drafts', desc: 'Loaded documents can be saved to Injection Drafts for editing before finalizing.' },
                  { label: 'Excel Upload', desc: 'Upload an Excel document prepared in the standard format from your PC to request approval.' },
                  { label: 'Edit Original Document', desc: 'Document edits should be made in the original Excel file.' },
                  { label: 'Drafting & Auto-Calc', desc: 'Totals compute automatically from order qty and unit price; use +/- to insert or remove rows.' },
                  { label: 'Alt + Click Drawing Link', desc: 'Hold Alt and click the item cell to link a PDF drawing from File Management.' },
                  { label: 'Inbox & Vendor Grouping', desc: 'Track and print approved injection orders grouped by vendor in AJ Injection Orders and Inbox.' }
                ]
              }
            ]
          };

    case 'INJECTION_SEARCH':
      return isKo
        ? {
            title: '사출 검색 (Injection Search)',
            subtitle: '품번 · 품명 · 기종 기반 발주 이력 검색',
            sections: [
              {
                heading: '검색 및 활용',
                items: [
                  { label: '통합 검색', desc: '기종, 품명, 도번, 사출처 키워드로 기존 사출발주 이력과 사양을 빠르게 조회할 수 있습니다.' }
                ]
              }
            ]
          }
        : {
            title: 'Injection Search',
            subtitle: 'Search historical injection orders & specs',
            sections: [
              {
                heading: 'Search & Lookup',
                items: [
                  { label: 'Keyword Filtering', desc: 'Filter past injection orders by model, item name, drawing number, or molding vendor.' }
                ]
              }
            ]
          };

    case 'VIETNAM':
      return isKo
        ? {
            title: `VN 베트남 — ${view.sub}`,
            subtitle: '수신처(Khách hàng) · 은행(Thụ hưởng) · 첨부 · 셀도구',
            sections: [
              {
                heading: '수신처 · 은행 관리 및 문서 작성',
                items: [
                  { label: 'Khách hàng (수신처 관리)', desc: '상단 버튼으로 거래처명·주소·TAX ID·연락처를 등록·수정하고, 수신처 선택 시 주소와 세무정보가 자동 입력됩니다.' },
                  { label: 'Thụ hưởng (은행 관리)', desc: 'VN 지불요청서 작성 시 수취인(Beneficiary)·계좌·은행명·은행주소를 등록해 두고 원클릭으로 불러옵니다.' },
                  { label: 'VN주문서', desc: '작성 중 사진란에 이미지를 캡처하여 붙여넣을 수 있습니다.' },
                  { label: 'VN임시저장 / 요청', desc: '작성 중 문서는 임시저장함에 보관했다가 이어서 수정 후 결재 요청할 수 있습니다.' }
                ]
              },
              {
                heading: '첨부파일 및 셀 편집',
                items: [
                  { label: 'Alt + 클릭 첨부 / 이미지 붙여넣기', desc: '품명·도번·규격 셀을 Alt + 클릭하면 PDF 도면을 연결하고, 이미지 칸에는 Ctrl+V로 사진을 붙여넣을 수 있습니다.' },
                  { label: '금액란 입력방법', desc: '단가입력에 0을 기입하면 금액란에 직접 입력할 수 있습니다.' },
                  { label: '병합 · 실선(외측/내측)', desc: '셀 드래그 후 상단 셀 도구에서 병합/해제, 정렬, 굵기, 실선 외측·내측 테두리를 적용합니다.' }
                ]
              }
            ]
          }
        : {
            title: `VN Vietnam — ${view.sub}`,
            subtitle: 'Khách hàng · Thụ hưởng · Attachments · Cell Tools',
            sections: [
              {
                heading: 'Vendor & Bank Managers',
                items: [
                  { label: 'Khách hàng (Vendor Manager)', desc: 'Register and select customer names, addresses, Tax IDs, and phone numbers to auto-fill document headers.' },
                  { label: 'Thụ hưởng (Bank Manager)', desc: 'For VN Payment Requests, store and auto-fill Beneficiary, Account No., Bank, and Bank Address profiles.' },
                  { label: 'VN Order', desc: 'While drafting, you can capture and paste images into the image slot.' },
                  { label: 'VN Drafts & Submission', desc: 'Save work-in-progress to VN Drafts and resume editing before submitting for approval.' }
                ]
              },
              {
                heading: 'Attachments & Table Tools',
                items: [
                  { label: 'Alt + Click File / Image Paste', desc: 'Alt + Click Item/Drawing/Spec cells to attach PDF files, or paste images directly into image slots.' },
                  { label: 'Manual Amount Input', desc: 'Enter 0 in Unit Price to unlock and type directly into the Amount field.' },
                  { label: 'Merge & Borders (Outer/Inner)', desc: 'Drag cells to merge/unmerge, align, bold, or apply Outer/Inner borders.' }
                ]
              }
            ]
          };

    case 'STORAGE':
      return isKo
        ? {
            title: '파일 관리함',
            subtitle: 'PDF 도면 업로드 및 발주서 연계',
            sections: [
              {
                heading: '도면 파일 관리',
                items: [
                  { label: '파일 업로드 및 검색', desc: 'PDF 도면·문서를 업로드해 보관하며, 발주서/사출/VN 문서에서 Alt + 클릭으로 바로 연결해 참조할 수 있습니다.' }
                ]
              }
            ]
          }
        : {
            title: 'File Management',
            subtitle: 'PDF drawing repository for PO linking',
            sections: [
              {
                heading: 'Drawing Files',
                items: [
                  { label: 'Upload & Link', desc: 'Upload and search PDF drawings here; link them directly inside PO, Injection, and Vietnam rows via Alt + Click.' }
                ]
              }
            ]
          };

    case 'NOTICE_BOARD':
      return isKo
        ? {
            title: '공지 및 요청사항',
            subtitle: '사내 공지 등록 및 이력 확인',
            sections: [
              {
                heading: '게시판 이용',
                items: [
                  { label: '작성 · 수정 · 삭제', desc: '업무 공지나 요청사항을 등록하고, 작성자 본인 또는 마스터 계정으로 내용을 수정·삭제할 수 있습니다.' }
                ]
              }
            ]
          }
        : {
            title: 'Notice & Requests',
            subtitle: 'Company announcements & requests',
            sections: [
              {
                heading: 'Notice Board',
                items: [
                  { label: 'Post, Edit & Delete', desc: 'Create announcements or requests; authors and Master can update or delete entries.' }
                ]
              }
            ]
          };

    case 'TRASH':
      return isKo
        ? {
            title: '휴지통',
            subtitle: '삭제 문서 임시 보관 및 복원 (7일 후 자동 영구삭제)',
            sections: [
              {
                heading: '복원 및 자동 정리',
                items: [
                  { label: '문서 복원 / 영구 삭제', desc: '삭제된 문서를 복원하거나 즉시 영구 삭제할 수 있습니다. 휴지통 이동 후 7일이 지나면 자동으로 영구 삭제됩니다.' },
                  { label: '결재반송 7일 자동 이동', desc: '주문서·발주서·사출·VN의 결재반송 문서는 반송 후 7일이 지나면 자동으로 휴지통으로 이동하며, 이후 휴지통에서 7일간 복구 가능합니다.' }
                ]
              }
            ]
          }
        : {
            title: 'Trash',
            subtitle: 'Deleted documents (auto-purged after 7 days)',
            sections: [
              {
                heading: 'Restore & Auto-Purge',
                items: [
                  { label: 'Restore or Delete', desc: 'Restore deleted documents within 7 days or purge them permanently before automatic 7-day cleanup.' },
                  { label: '7-Day Rejected Auto-Trash', desc: 'Rejected Order, PO, Injection, and VN documents move to Trash automatically after 7 days, then stay recoverable for another 7 days.' }
                ]
              }
            ]
          };

    case 'SETTINGS':
      return isKo
        ? {
            title: '사용자 및 시스템 설정',
            subtitle: '계정 관리 및 메뉴 접근 권한 설정',
            sections: [
              {
                heading: '계정 및 권한',
                items: [
                  { label: '사용자 추가 · 권한 지정', desc: '로그인 번호·이니셜(한글/영문)과 허용 메뉴를 계정별로 설정합니다. 이니셜 언어에 따라 사용 가이드 언어가 자동 전환됩니다.' }
                ]
              }
            ]
          }
        : {
            title: 'System Settings',
            subtitle: 'Account & menu permission management',
            sections: [
              {
                heading: 'Accounts & Permissions',
                items: [
                  { label: 'User & Menu Access', desc: 'Manage login IDs, initials, and menu permissions. User initials determine the language of this page guide automatically.' }
                ]
              }
            ]
          };
  }
}

export const PageGuideButton: React.FC<PageGuideButtonProps> = ({ currentView, userInitials, englishMode }) => {
  const isKo = !englishMode && /[가-힣]/.test(userInitials || '');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const content = useMemo(() => getGuideContent(currentView, isKo), [currentView, isKo]);

  // Reset open state when navigating between pages
  useEffect(() => {
    setIsOpen(false);
  }, [currentView]);

  // Outside click and Escape key close
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggleClick = () => {
    setIsOpen(prev => !prev);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center no-print z-40"
    >
      <button
        type="button"
        onClick={handleToggleClick}
        aria-expanded={isOpen}
        aria-label={isKo ? '페이지 사용 설명 열기' : 'Open page guide'}
        title={isKo ? '클릭하여 사용 설명 열기/닫기' : 'Click to toggle page guide'}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold tracking-tight transition-colors whitespace-nowrap select-none cursor-pointer ${
          isOpen
            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400 hover:text-slate-900 shadow-2xs'
        }`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 12 12"
          className={`w-2.5 h-2.5 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M6 9.5L1.2 3h9.6L6 9.5z" />
        </svg>
        <span>{isKo ? '사용 설명' : 'Page Guide'}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={content.title}
          className="absolute top-full left-0 mt-2 w-[min(92vw,460px)] bg-white border border-slate-200 rounded-xl shadow-2xl text-left z-50"
        >
          {/* Speech-bubble pointer caret */}
          <div
            aria-hidden="true"
            className="absolute -top-1.5 left-4 w-3 h-3 bg-white border-l border-t border-slate-200 rotate-45"
          />

          {/* Popover Header */}
          <div className="relative flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-100 bg-slate-50/70 rounded-t-xl">
            <div className="min-w-0">
              <div className="text-[13px] font-black text-slate-900 leading-snug truncate">
                {content.title}
              </div>
              <div className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                {content.subtitle}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={isKo ? '닫기' : 'Close'}
                className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 text-xs font-bold"
              >
                ×
              </button>
            </div>
          </div>

          {/* Popover Body */}
          <div className="px-4 py-3 max-h-[66vh] overflow-y-auto custom-scrollbar space-y-3.5">
            {content.sections.map((section, sIdx) => (
              <div
                key={section.heading}
                className={sIdx > 0 ? 'pt-3 border-t border-slate-100' : ''}
              >
                <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                  {section.heading}
                </h4>
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <li key={item.label} className="text-[12px] leading-relaxed text-slate-600">
                      <span className="font-bold text-slate-900">{item.label}</span>
                      <span className="mx-1.5 text-slate-300">—</span>
                      <span>{item.desc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
