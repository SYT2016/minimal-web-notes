document.addEventListener('DOMContentLoaded', () => {
    const noteList = document.getElementById('note-list');
    const noteCount = document.getElementById('note-count');
    const loadingTip = document.getElementById('loading-tip');
    const btnExport = document.getElementById('btn-export');
    const btnClear = document.getElementById('btn-clear');
    const errorTip = document.getElementById('error-tip');

    function showError(message) {
        errorTip.textContent = message;
        errorTip.classList.remove('hidden');
        setTimeout(() => {
            errorTip.classList.add('hidden');
        }, 5000);
    }

    function hideError() {
        errorTip.classList.add('hidden');
    }

    function loadNotes() {
        hideError();
        chrome.storage.sync.get(['notes'], (result) => {
            if (chrome.runtime.lastError) {
                loadingTip.textContent = '读取失败: ' + chrome.runtime.lastError.message;
                return;
            }

            const notes = result.notes || [];
            noteCount.textContent = `${notes.length} 条`;

            if (notes.length === 0) {
                loadingTip.textContent = '暂无笔记，右键选中文本即可添加';
                loadingTip.classList.remove('hidden');
                noteList.innerHTML = '';
                noteList.appendChild(loadingTip);
                return;
            }

            loadingTip.classList.add('hidden');
            noteList.innerHTML = '';

            const reversedNotes = [...notes].reverse();

            reversedNotes.forEach((note, displayIndex) => {
                const actualIndex = notes.length - 1 - displayIndex;

                const card = document.createElement('div');
                card.className = 'note-card';

                const contentText = note.text ? escapeHtml(note.text) : '(无内容)';
                const timeString = new Date(note.time).toLocaleString();
                const sourceText = note.source ? escapeHtml(note.source) : '未知来源';
                const url = note.url || '#';

                card.innerHTML = `
                    <button class="btn-delete" data-index="${actualIndex}" title="删除这条笔记">×</button>
                    <div class="note-content">${contentText}</div>
                    <div class="note-source">
                        <a href="${escapeHtml(url)}" target="_blank" title="打开原文">📄 ${sourceText}</a>
                    </div>
                    <div class="note-time">${timeString}</div>
                `;

                noteList.appendChild(card);
            });

            document.querySelectorAll('.btn-delete').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const index = parseInt(btn.getAttribute('data-index'));
                    deleteSingleNote(index);
                });
            });
        });
    }

    function deleteSingleNote(index) {
        chrome.storage.sync.get(['notes'], (result) => {
            if (chrome.runtime.lastError) {
                showError('删除失败: ' + chrome.runtime.lastError.message);
                return;
            }

            const notes = result.notes || [];
            if (index < 0 || index >= notes.length) {
                showError('删除失败: 笔记不存在');
                return;
            }

            notes.splice(index, 1);

            chrome.storage.sync.set({ notes: notes }, () => {
                if (chrome.runtime.lastError) {
                    showError('删除失败: ' + chrome.runtime.lastError.message);
                    return;
                }
                loadNotes();
            });
        });
    }

    // 导出 Word（修复乱码版）
    btnExport.addEventListener('click', () => {
        chrome.storage.sync.get(['notes'], (result) => {
            const notes = result.notes || [];
            if (notes.length === 0) {
                alert('暂无笔记可导出');
                return;
            }

            let htmlContent = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" 
      xmlns:w="urn:schemas-microsoft-com:office:word" 
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
    <title>极简网页笔记</title>
    <style>
        body { font-family: "Microsoft YaHei", SimSun, sans-serif; font-size: 12pt; line-height: 1.8; }
        h1 { text-align: center; color: #333; font-size: 18pt; }
        .info { text-align: center; color: #666; font-size: 10pt; margin-bottom: 20px; }
        .hint { color: #666; font-size: 10pt; margin-bottom: 10px; padding: 8px; background: #f5f5f5; border-left: 3px solid #4CAF50; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th { background-color: #4CAF50; color: white; padding: 10px; text-align: left; font-size: 11pt; }
        td { padding: 10px; border-bottom: 1px solid #ddd; vertical-align: top; }
        .num { width: 40px; text-align: center; font-weight: bold; color: #4CAF50; }
        .time { width: 130px; color: #666; font-size: 10pt; }
        .source { width: 180px; font-size: 10pt; }
        .source a { color: #2196F3; text-decoration: underline; }
        .content { color: #333; }
        .learned { width: 90px; text-align: center; color: #666; font-size: 10pt; }
        .checkbox { font-size: 14pt; color: #999; }
        .checkbox-checked { font-size: 14pt; color: #4CAF50; }
    </style>
</head>
<body>
    <h1>极简网页笔记</h1>
    <div class="info">导出时间：${new Date().toLocaleString()} &nbsp;|&nbsp; 共 ${notes.length} 条笔记</div>
    <div class="hint">
        <b>使用说明：</b>在"已学"列中，将 <span class="checkbox">□</span> 手动改为 <span class="checkbox-checked">☑</span> 来标记已掌握的知识点。<br>
        复习时可通过 Word 的<b>查找功能</b>（Ctrl+F）搜索"☑"或"□"来筛选已学会/未学会的内容。
    </div>
    <table>
        <thead>
            <tr>
                <th style="width:40px">序号</th>
                <th style="width:130px">时间</th>
                <th style="width:180px">来源</th>
                <th style="width:90px">已学</th>
                <th>笔记内容</th>
            </tr>
        </thead>
        <tbody>
`;

            [...notes].reverse().forEach((note, index) => {
                const time = new Date(note.time).toLocaleString();
                const source = escapeHtml(note.source || '未知来源');
                const content = escapeHtml(note.text || '(无内容)').replace(/\n/g, '<br>');
                const noteUrl = note.url || '';

                let sourceCell;
                if (noteUrl) {
                    sourceCell = `<a href="${escapeHtml(noteUrl)}">${source}</a>`;
                } else {
                    sourceCell = source;
                }

                htmlContent += `
            <tr>
                <td class="num">${index + 1}</td>
                <td class="time">${time}</td>
                <td class="source">${sourceCell}</td>
                <td class="learned"><span class="checkbox">□</span> done</td>
                <td class="content">${content}</td>
            </tr>
`;
            });

            htmlContent += `
        </tbody>
    </table>
</body>
</html>`;

            // 关键修复：添加 UTF-8 BOM 头，确保 Word 正确识别编码
            const BOM = '\uFEFF';
            const fullContent = BOM + htmlContent;

            const blob = new Blob([fullContent], { 
                type: 'text/html;charset=utf-8' 
            });
            const blobUrl = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = blobUrl;
            // 生成文件名：极简网页笔记_YYYYMMDD_HHMM.doc
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const hour = String(now.getHours()).padStart(2, '0');
            const minute = String(now.getMinutes()).padStart(2, '0');
            const filename = `极简网页笔记_${year}${month}${day}_${hour}${minute}.doc`;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            URL.revokeObjectURL(blobUrl);
        });
    });

    btnClear.addEventListener('click', () => {
        chrome.storage.sync.get(['notes'], (result) => {
            const notes = result.notes || [];
            if (notes.length === 0) {
                alert('笔记已经是空的了');
                return;
            }

            if (confirm(`确定要清空所有 ${notes.length} 条笔记吗？\n此操作不可恢复！`)) {
                chrome.storage.sync.set({ notes: [] }, () => {
                    if (chrome.runtime.lastError) {
                        showError('清空失败: ' + chrome.runtime.lastError.message);
                    } else {
                        loadNotes();
                        alert('已清空所有笔记');
                    }
                });
            }
        });
    });

    function escapeHtml(text) {
        if (!text) return '';
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    loadNotes();
});
