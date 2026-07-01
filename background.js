chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "addToNotes",
    title: "加入极简笔记",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "addToNotes" && info.selectionText) {
    const newNote = {
      text: info.selectionText.trim(),
      source: tab.title,
      url: tab.url,
      time: Date.now()
    };

    chrome.storage.sync.getBytesInUse(['notes'], (bytesInUse) => {
      if (chrome.runtime.lastError) {
        console.error("检查存储空间失败:", chrome.runtime.lastError);
        doSave(newNote);
        return;
      }

      const MAX_SYNC_BYTES = 102400;
      const remaining = MAX_SYNC_BYTES - bytesInUse;
      const noteSize = JSON.stringify(newNote).length;

      if (remaining < noteSize + 512) {
        chrome.notifications.create({
          type: 'basic',
          title: '⚠️ 存储空间已满',
          message: '云存储空间已满，无法新增笔记。请先导出或删除一些笔记后再添加。'
        }, (notificationId) => {
          if (chrome.runtime.lastError) {
            console.error("通知发送失败:", chrome.runtime.lastError);
          }
        });

        console.warn("存储空间不足，已用:", bytesInUse, "字节，剩余:", remaining, "字节");
        return;
      }

      doSave(newNote);
    });
  }
});

function doSave(newNote) {
  chrome.storage.sync.get(['notes'], (result) => {
    const notes = result.notes || [];
    notes.push(newNote);

    chrome.storage.sync.set({ notes: notes }, () => {
      if (chrome.runtime.lastError) {
        console.error("保存失败:", chrome.runtime.lastError);
        if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('QUOTA')) {
          chrome.notifications.create({
            type: 'basic',
            title: '⚠️ 存储空间已满',
            message: '云存储空间已满，无法新增笔记。请先导出或删除一些笔记后再添加。'
          });
        }
      } else {
        console.log("笔记已保存！当前共", notes.length, "条");
      }
    });
  });
}
