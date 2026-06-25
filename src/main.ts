import './style.css';

// Types & Interfaces
interface Manual {
  id: string;
  name: string;
  text: string;
  url: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface GraphData {
  nodes: { id: string; label: string; group: 'system' | 'component' }[];
  edges: { from: string; to: string; label?: string }[];
}

interface ChecklistItem {
  step: number;
  description: string;
  type: 'warning' | 'inspection' | 'verification';
}

// Global PDF.js and Vis.js references loaded from CDN
const pdfjsLib = (window as any).pdfjsLib;
if (pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
}
const vis = (window as any).vis;

// State Variables
const manuals: Manual[] = [];
let activeManual: Manual | null = null;
let geminiApiKey: string = localStorage.getItem('gemini_api_key') || '';
let chatHistory: ChatMessage[] = [];
let activeTab: 'viewer' | 'mindmap' | 'checklist' = 'viewer';
let activeNetwork: any = null; // Store Vis.js Network instance
let activeMobileView: 'library' | 'workspace' | 'chat' = 'library';

// DOM Elements
const geminiKeyInput = document.getElementById('gemini-key-input') as HTMLInputElement;
const ledIndicator = document.getElementById('led-indicator') as HTMLDivElement;
const apiStatusText = document.getElementById('api-status-text') as HTMLSpanElement;

const fileDropZone = document.getElementById('file-drop-zone') as HTMLDivElement;
const pdfFileInput = document.getElementById('pdf-file-input') as HTMLInputElement;
const manualsList = document.getElementById('manuals-list') as HTMLDivElement;
const emptyLibraryMsg = document.getElementById('empty-library-msg') as HTMLParagraphElement;

const tabBtnViewer = document.getElementById('tab-btn-viewer') as HTMLButtonElement;
const tabBtnMindmap = document.getElementById('tab-btn-mindmap') as HTMLButtonElement;
const tabBtnChecklist = document.getElementById('tab-btn-checklist') as HTMLButtonElement;
const tabActionIndicator = document.getElementById('tab-action-indicator') as HTMLDivElement;

const placeholderView = document.getElementById('placeholder-view') as HTMLDivElement;
const tipContent = document.getElementById('tip-content') as HTMLParagraphElement;

const viewerTabContent = document.getElementById('viewer-tab-content') as HTMLDivElement;
const pdfViewerFrame = document.getElementById('pdf-viewer-frame') as HTMLIFrameElement;

const mindmapTabContent = document.getElementById('mindmap-tab-content') as HTMLDivElement;
const generateMapBtn = document.getElementById('generate-map-btn') as HTMLButtonElement;
const mindmapLoading = document.getElementById('mindmap-loading') as HTMLDivElement;
const visContainer = document.getElementById('vis-container') as HTMLDivElement;

const checklistTabContent = document.getElementById('checklist-tab-content') as HTMLDivElement;
const generateChecklistBtn = document.getElementById('generate-checklist-btn') as HTMLButtonElement;
const checklistBody = document.getElementById('checklist-body') as HTMLDivElement;
const checklistLoading = document.getElementById('checklist-loading') as HTMLDivElement;

const chatHistoryDiv = document.getElementById('chat-history') as HTMLDivElement;
const chatForm = document.getElementById('chat-form') as HTMLFormElement;
const chatInput = document.getElementById('chat-input') as HTMLInputElement;

// Curated cockpit aviation safety and diagnostics tips
const SAFETY_TIPS = [
  "Verify all lockwire installations. Always pull lockwire tight and ensure the pigtail is between 1/4 to 1/2 inch in length with 6 to 8 twists per inch.",
  "ATA Chapter 24 governs Electrical Power Systems. Always disconnect battery connections and attach warning tags before working on electrical components.",
  "FOD (Foreign Object Debris) Prevention: Check your tool bag before and after every maintenance procedure. A single forgotten wrench can jam control cables.",
  "Hydraulic fluid (Skydrol) is highly corrosive and can cause severe skin irritation. Always wear protective goggles and gloves during system servicing.",
  "Tire Wear Indicators: Check tire grooves during every pre-flight inspection. Replace tires if wear reaches the bottom of any groove at any spot.",
  "Torque limits are critical. Never guess the torque value. Always consult the specific AMM task instructions and use a calibrated torque wrench.",
  "ATA Chapter 29 governs Hydraulic Power. Ensure hydraulic reservoir pressures are fully vented before loosening system fittings or filters."
];

// Initialize Tip Rotator
let tipIndex = 0;
function startTipRotator() {
  function typeTip(text: string) {
    let charIndex = 0;
    tipContent.classList.add('typing-cursor');
    tipContent.innerHTML = '';
    
    function nextChar() {
      // Don't keep typing if manual was loaded and placeholder is gone
      if (placeholderView.classList.contains('hidden')) {
        tipContent.classList.remove('typing-cursor');
        return;
      }
      
      if (charIndex < text.length) {
        tipContent.innerHTML += text.charAt(charIndex);
        charIndex++;
        setTimeout(nextChar, 25);
      } else {
        tipContent.classList.remove('typing-cursor');
      }
    }
    nextChar();
  }

  typeTip(SAFETY_TIPS[tipIndex]);

  setInterval(() => {
    if (placeholderView.classList.contains('hidden')) return;
    tipIndex = (tipIndex + 1) % SAFETY_TIPS.length;
    typeTip(SAFETY_TIPS[tipIndex]);
  }, 12000);
}

// 1. API Key Validation
async function validateApiKey(key: string, persist: boolean = true): Promise<boolean> {
  if (!key.trim()) {
    ledIndicator.className = 'w-3.5 h-3.5 rounded-full led-amber transition-all duration-300';
    apiStatusText.innerText = 'OFFLINE';
    apiStatusText.className = 'text-amber-500 font-bold uppercase tracking-wider';
    return false;
  }

  // Set visual status to Connecting (pulsing amber)
  ledIndicator.className = 'w-3.5 h-3.5 rounded-full led-amber transition-all duration-300 animate-pulse';
  apiStatusText.innerText = 'CONNECTING';
  apiStatusText.className = 'text-amber-500 font-bold uppercase tracking-wider animate-pulse';

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${key}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Ping test. Respond with one word.' }] }]
      })
    });

    if (response.ok) {
      ledIndicator.className = 'w-3.5 h-3.5 rounded-full led-green transition-all duration-300';
      apiStatusText.innerText = 'CONNECTED';
      apiStatusText.className = 'text-emerald-500 font-bold uppercase tracking-wider';
      geminiApiKey = key;
      if (persist) {
        localStorage.setItem('gemini_api_key', key);
      }
      return true;
    } else {
      throw new Error('Validation failed');
    }
  } catch (error) {
    ledIndicator.className = 'w-3.5 h-3.5 rounded-full led-red transition-all duration-300';
    apiStatusText.innerText = 'INVALID KEY';
    apiStatusText.className = 'text-rose-500 font-bold uppercase tracking-wider';
    return false;
  }
}

// Trigger validation on load if key exists
if (geminiApiKey) {
  geminiKeyInput.value = geminiApiKey;
  validateApiKey(geminiApiKey, false);
}

// Listen for key inputs
geminiKeyInput.addEventListener('change', () => {
  const newKey = geminiKeyInput.value.trim();
  validateApiKey(newKey);
});

// Helper: robustly parse JSON from LLM response text
function extractJson(text: string, isArray: boolean = false): any {
  const startChar = isArray ? '[' : '{';
  const endChar = isArray ? ']' : '}';
  
  const startIdx = text.indexOf(startChar);
  const endIdx = text.lastIndexOf(endChar);
  
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('Valid JSON bounds not found in model reply.');
  }
  
  const rawJson = text.substring(startIdx, endIdx + 1);
  return JSON.parse(rawJson);
}

// 2. Local PDF text extraction
async function extractTextFromPdf(arrayBuffer: ArrayBuffer, onProgress: (loaded: number, total: number) => void): Promise<string> {
  if (!pdfjsLib) {
    throw new Error('PDF.js library is not loaded.');
  }

  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item: any) => item.str);
    fullText += `--- PAGE ${i} ---\n` + strings.join(' ') + '\n\n';
    onProgress(i, pdf.numPages);
  }

  return fullText;
}

// Add system log in chat history
function appendSystemChat(text: string, title: string = 'System Terminal', isError: boolean = false) {
  const borderClass = isError ? 'border-rose-500/40 bg-rose-500/5 text-rose-400' : 'border-emerald-500/40 bg-emerald-500/5 text-emerald-400';
  const titleClass = isError ? 'text-rose-400' : 'text-emerald-400';
  
  const chatBubble = document.createElement('div');
  chatBubble.className = `flex flex-col gap-1 border-l-2 ${borderClass} p-3 rounded-r-lg max-w-[90%] self-start font-mono`;
  chatBubble.innerHTML = `
    <span class="text-[10px] ${titleClass} font-bold uppercase">${title}</span>
    <p class="text-xs text-slate-200 leading-relaxed">${text}</p>
  `;
  chatHistoryDiv.appendChild(chatBubble);
  chatHistoryDiv.scrollTop = chatHistoryDiv.scrollHeight;
}

// Manage uploads
async function handlePdfFiles(files: FileList) {
  emptyLibraryMsg.classList.add('hidden');

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (file.type !== 'application/pdf') {
      appendSystemChat(`File "${file.name}" is not a valid PDF.`, 'Upload Error', true);
      continue;
    }

    const manualId = `man_${Date.now()}_${i}`;
    const objectUrl = URL.createObjectURL(file);
    
    // Add temporary visual item to manuals list indicating loading
    const listElement = document.createElement('div');
    listElement.id = manualId;
    listElement.className = 'flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded p-2 text-xs font-mono text-amber-500 animate-pulse';
    listElement.innerHTML = `
      <span class="truncate pr-2">${file.name}</span>
      <span class="text-[10px] text-slate-500">PARSING...</span>
    `;
    manualsList.appendChild(listElement);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const text = await extractTextFromPdf(arrayBuffer, (loaded, total) => {
        const percent = Math.round((loaded / total) * 100);
        listElement.innerHTML = `
          <span class="truncate pr-2">${file.name}</span>
          <span class="text-[10px] text-slate-400 font-bold">${percent}%</span>
        `;
      });

      const newManual: Manual = {
        id: manualId,
        name: file.name,
        text: text,
        url: objectUrl
      };

      manuals.push(newManual);
      
      // Update list element to static state with handlers
      listElement.className = 'flex items-center justify-between bg-slate-900/40 border border-slate-800 rounded p-2 text-xs font-mono text-slate-300 hover:border-amber-500/40 transition-colors duration-200 cursor-pointer';
      listElement.innerHTML = `
        <span class="truncate select-none pointer-events-none">${file.name}</span>
        <button class="delete-manual-btn text-slate-500 hover:text-rose-500 focus:outline-none p-1 transition-colors duration-150" data-id="${manualId}">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      `;

      // Set as active
      selectManual(newManual);
      appendSystemChat(`Successfully parsed and loaded manual "${file.name}". (${Math.round(text.length / 1024)} KB of extracted text)`, 'Library Terminal');

    } catch (err: any) {
      listElement.remove();
      appendSystemChat(`Failed to parse PDF "${file.name}": ${err.message}`, 'Upload Error', true);
      
      if (manuals.length === 0) {
        emptyLibraryMsg.classList.remove('hidden');
      }
    }
  }
}

// Select a manual
function selectManual(manual: Manual) {
  activeManual = manual;
  
  // Highlight active item in left sidebar list
  const listItems = manualsList.querySelectorAll('div');
  listItems.forEach(item => {
    if (item.id === manual.id) {
      item.classList.add('border-amber-500/60', 'bg-amber-500/5', 'text-amber-500');
      item.classList.remove('border-slate-800', 'bg-slate-900/40', 'text-slate-300');
    } else {
      item.classList.remove('border-amber-500/60', 'bg-amber-500/5', 'text-amber-500');
      item.classList.add('border-slate-800', 'bg-slate-900/40', 'text-slate-300');
    }
  });

  // Update tabs indicators
  tabActionIndicator.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ACTIVE: ${manual.name.substring(0, 15)}...`;
  tabActionIndicator.className = 'text-[10px] text-emerald-400 uppercase font-mono tracking-widest flex items-center gap-1.5';

  // Toggle View
  placeholderView.classList.add('hidden');
  updateTabDisplay();

  // Mobile: auto switch view to workspace panel when a manual is loaded
  activeMobileView = 'workspace';
  updateMobileViewDisplay();
}

// Remove a manual
function deleteManual(id: string) {
  const index = manuals.findIndex(m => m.id === id);
  if (index !== -1) {
    const deletedManual = manuals[index];
    URL.revokeObjectURL(deletedManual.url); // Free memory
    manuals.splice(index, 1);
    
    // Remove element from UI
    const el = document.getElementById(id);
    if (el) el.remove();

    appendSystemChat(`Removed manual "${deletedManual.name}" from storage.`, 'Library Terminal');

    // If active manual was deleted, clear or select another
    if (activeManual?.id === id) {
      if (manuals.length > 0) {
        selectManual(manuals[manuals.length - 1]);
      } else {
        activeManual = null;
        pdfViewerFrame.src = 'about:blank';
        placeholderView.classList.remove('hidden');
        emptyLibraryMsg.classList.remove('hidden');
        tabActionIndicator.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-slate-500"></span> STANDBY`;
        tabActionIndicator.className = 'text-[10px] text-slate-500 uppercase font-mono tracking-widest flex items-center gap-1.5';
        
        // Reset checklist to empty state
        resetChecklistUI();
        // Clear active networks
        if (activeNetwork) {
          activeNetwork.destroy();
          activeNetwork = null;
        }
        visContainer.innerHTML = '';
      }
    }
  }
}

// Reset Checklist UI
function resetChecklistUI() {
  checklistBody.innerHTML = `
    <div class="flex-1 flex flex-col items-center justify-center p-6 text-center border border-slate-800/50 rounded-lg bg-slate-950/20 text-slate-500 text-xs">
      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mb-2 text-slate-600">
        <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
        <path d="m9 12 2 2 4-4"/>
      </svg>
      <span class="uppercase tracking-wider">No checklist generated.</span>
      <span class="text-[10px] text-slate-600 mt-1">Select a manual and click the button to construct a step-by-step procedure.</span>
    </div>
  `;
}

// Manuals list delegation (clicking items to select, or delete button to delete)
manualsList.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const deleteBtn = target.closest('.delete-manual-btn') as HTMLButtonElement;
  
  if (deleteBtn) {
    e.stopPropagation();
    const id = deleteBtn.getAttribute('data-id');
    if (id) deleteManual(id);
  } else {
    const listItem = target.closest('div') as HTMLDivElement;
    if (listItem && listItem.id) {
      const selected = manuals.find(m => m.id === listItem.id);
      if (selected) selectManual(selected);
    }
  }
});

// Drag and Drop Listeners
fileDropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  fileDropZone.classList.add('border-amber-500/80', 'bg-amber-500/5');
});

fileDropZone.addEventListener('dragleave', () => {
  fileDropZone.classList.remove('border-amber-500/80', 'bg-amber-500/5');
});

fileDropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  fileDropZone.classList.remove('border-amber-500/80', 'bg-amber-500/5');
  if (e.dataTransfer && e.dataTransfer.files.length > 0) {
    handlePdfFiles(e.dataTransfer.files);
  }
});

fileDropZone.addEventListener('click', () => {
  pdfFileInput.click();
});

pdfFileInput.addEventListener('change', () => {
  if (pdfFileInput.files && pdfFileInput.files.length > 0) {
    handlePdfFiles(pdfFileInput.files);
  }
});

// 3. Tab Navigation & Rendering
function updateTabDisplay() {
  // Toggle active styling classes on buttons
  const buttons = [tabBtnViewer, tabBtnMindmap, tabBtnChecklist];
  buttons.forEach(btn => {
    btn.className = 'px-4 py-1.5 text-xs font-mono font-medium tracking-wider rounded border border-slate-800 bg-slate-900/40 text-slate-400 uppercase hover:text-slate-200 focus:outline-none transition-all duration-200';
  });

  const activeBtn = 
    activeTab === 'viewer' ? tabBtnViewer : 
    activeTab === 'mindmap' ? tabBtnMindmap : tabBtnChecklist;
    
  activeBtn.className = 'px-4 py-1.5 text-xs font-mono font-bold tracking-wider rounded border border-amber-500/30 bg-amber-500/10 text-amber-400 uppercase focus:outline-none transition-all duration-200';

  // Toggle content panes visibility
  viewerTabContent.classList.add('hidden');
  mindmapTabContent.classList.add('hidden');
  checklistTabContent.classList.add('hidden');
  placeholderView.classList.add('hidden');

  if (activeTab === 'viewer') {
    if (!activeManual) {
      placeholderView.classList.remove('hidden');
    } else {
      viewerTabContent.classList.remove('hidden');
      if (pdfViewerFrame.src !== activeManual.url) {
        pdfViewerFrame.src = activeManual.url;
      }
    }
  } else if (activeTab === 'mindmap') {
    mindmapTabContent.classList.remove('hidden');
    if (activeNetwork) {
      setTimeout(() => {
        activeNetwork.setSize('100%', '100%');
        activeNetwork.redraw();
        activeNetwork.fit();
      }, 50);
    }
  } else if (activeTab === 'checklist') {
    checklistTabContent.classList.remove('hidden');
  }
}

tabBtnViewer.addEventListener('click', () => { activeTab = 'viewer'; updateTabDisplay(); });
tabBtnMindmap.addEventListener('click', () => { activeTab = 'mindmap'; updateTabDisplay(); });
tabBtnChecklist.addEventListener('click', () => { activeTab = 'checklist'; updateTabDisplay(); });

// Mobile View DOM Selectors
const sidebarPanel = document.getElementById('sidebar-panel') as HTMLDivElement;
const workspacePanel = document.getElementById('workspace-panel') as HTMLDivElement;
const chatPanel = document.getElementById('chat-panel') as HTMLDivElement;

const mobileNavBtnLibrary = document.getElementById('mobile-nav-btn-library') as HTMLButtonElement;
const mobileNavBtnWorkspace = document.getElementById('mobile-nav-btn-workspace') as HTMLButtonElement;
const mobileNavBtnChat = document.getElementById('mobile-nav-btn-chat') as HTMLButtonElement;

// Mobile View Display toggler
function updateMobileViewDisplay() {
  if (!sidebarPanel || !workspacePanel || !chatPanel || !mobileNavBtnLibrary || !mobileNavBtnWorkspace || !mobileNavBtnChat) return;

  const isDesktop = window.innerWidth >= 1024;
  
  if (isDesktop) {
    // Ensure all panels are visible on desktop view
    sidebarPanel.classList.remove('hidden');
    workspacePanel.classList.remove('hidden');
    chatPanel.classList.remove('hidden');
    return;
  }

  sidebarPanel.classList.add('hidden');
  workspacePanel.classList.add('hidden');
  chatPanel.classList.add('hidden');

  if (activeMobileView === 'library') {
    sidebarPanel.classList.remove('hidden');
  } else if (activeMobileView === 'workspace') {
    workspacePanel.classList.remove('hidden');
    // Force vis redraw if active
    if (activeNetwork && activeTab === 'mindmap') {
      setTimeout(() => {
        activeNetwork.setSize('100%', '100%');
        activeNetwork.redraw();
        activeNetwork.fit();
      }, 50);
    }
  } else if (activeMobileView === 'chat') {
    chatPanel.classList.remove('hidden');
  }

  // Update button highlight styling
  const buttons = [mobileNavBtnLibrary, mobileNavBtnWorkspace, mobileNavBtnChat];
  buttons.forEach(btn => {
    btn.className = 'flex flex-col items-center justify-center gap-1 text-[9px] sm:text-[10px] text-slate-400 uppercase transition-all duration-200 bg-transparent border-none outline-none cursor-pointer';
  });

  const activeBtn = 
    activeMobileView === 'library' ? mobileNavBtnLibrary :
    activeMobileView === 'workspace' ? mobileNavBtnWorkspace : mobileNavBtnChat;

  if (activeMobileView === 'chat') {
    activeBtn.className = 'flex flex-col items-center justify-center gap-1 text-[9px] sm:text-[10px] text-emerald-500 font-bold uppercase transition-all duration-200 bg-transparent border-none outline-none cursor-pointer';
  } else {
    activeBtn.className = 'flex flex-col items-center justify-center gap-1 text-[9px] sm:text-[10px] text-amber-500 font-bold uppercase transition-all duration-200 bg-transparent border-none outline-none cursor-pointer';
  }
}

// Mobile Nav Event Listeners
mobileNavBtnLibrary.addEventListener('click', () => { activeMobileView = 'library'; updateMobileViewDisplay(); });
mobileNavBtnWorkspace.addEventListener('click', () => { activeMobileView = 'workspace'; updateMobileViewDisplay(); });
mobileNavBtnChat.addEventListener('click', () => { activeMobileView = 'chat'; updateMobileViewDisplay(); });

// Initialize Mobile View setup on load and window resize
updateMobileViewDisplay();
window.addEventListener('resize', updateMobileViewDisplay);

// 4. Custom Markdown & Formatting logic for Chat Bubble rendering
function formatMarkdown(text: string): string {
  // Prevent XSS
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Formatting lists/bullet lines
  const lines = escaped.split('\n');
  const formattedLines = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const innerText = trimmed.substring(2);
      return `<li class="ml-5 list-disc text-[11px] text-slate-300 font-sans leading-relaxed my-0.5">${formatInlineStyles(innerText)}</li>`;
    }
    if (trimmed.match(/^\d+\.\s/)) {
      const innerText = trimmed.replace(/^\d+\.\s/, '');
      return `<li class="ml-5 list-decimal text-[11px] text-slate-300 font-sans leading-relaxed my-0.5">${formatInlineStyles(innerText)}</li>`;
    }
    if (!trimmed) {
      return '<div class="h-2"></div>';
    }
    return `<p class="text-[11px] text-slate-300 leading-relaxed my-1 font-sans">${formatInlineStyles(line)}</p>`;
  });

  return formattedLines.join('\n');
}

function formatInlineStyles(text: string): string {
  // Bold formatting (**text**)
  let styled = text.replace(/\*\*(.*?)\*\*/g, '<strong class="text-amber-500 font-bold">$1</strong>');

  // Placeholders array to hold generated buttons
  const placeholders: string[] = [];

  // 1. Bracketed page citations: e.g. [Page 5: "disconnect battery"], [Page 5: disconnect battery], [Page 5]
  styled = styled.replace(/\[Page\s+(\d+)(?:[\s,;:-]+(.*?)[\s]*?)?\]/gi, (_, pageNum, snippet) => {
    const cleanSnippet = snippet ? snippet.trim().replace(/^["'“`]+|["'”`]+$/g, '') : '';
    const pageAttr = `data-page="${pageNum}"`;
    const snippetAttr = cleanSnippet ? `data-snippet="${encodeURIComponent(cleanSnippet)}"` : '';
    const displaySnippet = cleanSnippet ? `: &ldquo;${cleanSnippet}&rdquo;` : '';
    
    const buttonHtml = `<button class="pdf-jump-btn bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 active:bg-emerald-500/40 text-emerald-400 px-1.5 py-0.5 rounded font-mono text-[9px] cursor-pointer font-semibold uppercase tracking-wider inline-flex items-center gap-1 transition-colors my-0.5" ${pageAttr} ${snippetAttr}>
      <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="inline">
        <path d="M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
      </svg>
      Page ${pageNum}${displaySnippet}
    </button>`;
    
    placeholders.push(buttonHtml);
    return `__PDF_BTN_PLACEHOLDER_${placeholders.length - 1}__`;
  });

  // 2. Loose textual page references: e.g., "page 5", "Page 12", "pg. 8" (since bracketed ones are now placeholders, this won't double-wrap them!)
  styled = styled.replace(/\b(?:Page|page|pg\.?)\s+(\d+)\b/gi, (_, pageNum) => {
    const pageAttr = `data-page="${pageNum}"`;
    const buttonHtml = `<button class="pdf-jump-btn bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/20 text-emerald-400 px-1 py-0.5 rounded font-mono text-[9px] cursor-pointer font-semibold uppercase tracking-wider inline-flex items-center gap-1 transition-colors my-0.5" ${pageAttr}>
      <svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="inline">
        <path d="M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
      </svg>
      Page ${pageNum}
    </button>`;
    
    placeholders.push(buttonHtml);
    return `__PDF_BTN_PLACEHOLDER_${placeholders.length - 1}__`;
  });

  // Restore placeholders
  for (let i = 0; i < placeholders.length; i++) {
    styled = styled.replace(`__PDF_BTN_PLACEHOLDER_${i}__`, placeholders[i]);
  }

  // Custom badges for explicit citations [ATA XX] or [Section X-Y]
  styled = styled.replace(/\[((?:AMM|ATA|Section|Task)[\s\d\-:\/A-Za-z]+)\]/gi, (_, citation) => {
    return `<span class="bg-amber-500/15 border border-amber-500/35 text-amber-400 px-1 py-0.5 rounded font-mono text-[9px] inline-block font-semibold tracking-wide">${citation}</span>`;
  });

  // Inline tags for AMM / ATA references not wrapped in brackets
  styled = styled.replace(/\b(AMM\s+Task\s+[\d\-]+|Section\s+\d+-\d+|ATA\s+Chapter\s+\d+|ATA\s+[\d\-]+)\b/gi, (match) => {
    return `<span class="bg-amber-500/10 border border-amber-500/25 text-amber-400 px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold">${match}</span>`;
  });

  // Inline code block (`code`)
  styled = styled.replace(/`(.*?)`/g, '<code class="bg-slate-950 text-emerald-400 border border-slate-900/50 px-1 py-0.5 rounded font-mono text-[10px]">$1</code>');

  return styled;
}

// Append Chat Message Bubbles
function appendMessage(role: 'user' | 'model', text: string) {
  const isUser = role === 'user';
  const chatBubble = document.createElement('div');
  
  if (isUser) {
    chatBubble.className = 'flex flex-col gap-1 bg-[#1a2333] border border-slate-800 p-3 rounded-l-lg rounded-tr-lg max-w-[85%] self-end';
    chatBubble.innerHTML = `
      <span class="text-[9px] font-mono text-slate-400 font-bold uppercase tracking-wider text-right">Technician</span>
      <p class="text-xs text-slate-200 leading-relaxed font-mono whitespace-pre-line">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
    `;
  } else {
    chatBubble.className = 'flex flex-col gap-1 border-l-2 border-emerald-500/40 bg-emerald-500/5 p-3 rounded-r-lg max-w-[90%] self-start';
    chatBubble.innerHTML = `
      <span class="text-[9px] font-mono text-emerald-400 font-bold uppercase tracking-wider">Aero Assistant</span>
      <div class="chat-response-content">${formatMarkdown(text)}</div>
    `;
  }
  
  chatHistoryDiv.appendChild(chatBubble);
  chatHistoryDiv.scrollTop = chatHistoryDiv.scrollHeight;
}

// 5. Query Gemini API
async function askGemini(userQuery: string) {
  if (!geminiApiKey) {
    appendSystemChat('No Gemini API key is configured. Please enter a valid key in the cockpit header link status input to talk to the AI.', 'Security Block', true);
    return;
  }

  // Push user msg to local history
  chatHistory.push({ role: 'user', text: userQuery });
  appendMessage('user', userQuery);
  
  // Show typing loader
  const typingIndicator = document.createElement('div');
  typingIndicator.id = 'ai-typing-indicator';
  typingIndicator.className = 'flex items-center gap-1.5 p-2 bg-emerald-500/5 border-l-2 border-emerald-500/20 text-slate-400 font-mono text-[10px] rounded-r self-start animate-pulse';
  typingIndicator.innerHTML = `
    <span class="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce"></span>
    <span class="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style="animation-delay: 0.2s"></span>
    <span class="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style="animation-delay: 0.4s"></span>
    <span class="uppercase tracking-widest">TRANSMITTING TELEMETRY...</span>
  `;
  chatHistoryDiv.appendChild(typingIndicator);
  chatHistoryDiv.scrollTop = chatHistoryDiv.scrollHeight;

  // Build System Instructions
  let systemInstructions = `You are an Expert Aviation Maintenance Instructor and Technical Inspector.
Your role is to explain complex technical jargon, AMM (Aircraft Maintenance Manual) steps, and ATA chapters into clear, simplified English or Arabic based on the user's input.

CRITICAL CITATION & PAGE-LINK REQUIREMENT: 
1. When drawing or extracting data from the document context, you MUST cite the source by specifying the page number and a short exact text snippet (2 to 5 words) that represents the key answer in the text.
2. Use this EXACT format: [Page N: "snippet"]. For example, [Page 5: "primary battery coupling"] or [Page 12: "hydraulic reservoir level"].
3. Never output just page numbers; always include the snippet in this exact structure so that the cockpit telemetry can parse it and automatically display and highlight the source page and text for the technician.

AGENTIC BEHAVIOR RULES:
1. If the user asks general aviation questions (e.g., "What is a turbine cycle?", "How does a turbofan work?", "What is locking wire?"), answer directly using your general knowledge.
2. If the user asks about the specific uploaded document/manual, or references parts of it, you MUST restrict your answers and knowledge to the provided document context. If the answer cannot be found in the document context, state that it is not in the manual context. Do not make up facts outside the document context if asked about it.
`;

  if (activeManual) {
    systemInstructions += `\nHere is the context of the currently active manual (${activeManual.name}):
<manual_context>
${activeManual.text.substring(0, 150000)}
</manual_context>`;
  } else {
    systemInstructions += `\nCurrently, no manual is uploaded. Notify the user they can upload an aircraft manual in the library and answer general aviation questions.`;
  }

  try {
    const contents = chatHistory.map(msg => ({
      role: msg.role,
      parts: [{ text: msg.text }]
    }));

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: contents,
        systemInstruction: {
          parts: [{ text: systemInstructions }]
        }
      })
    });

    // Remove loader
    const typingIndicatorEl = document.getElementById('ai-typing-indicator');
    if (typingIndicatorEl) typingIndicatorEl.remove();

    if (!response.ok) {
      throw new Error(`API Response Code: ${response.status}`);
    }

    const data = await response.json();
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'TRANSMISSION ERROR: No telemetry content received from Gemini model.';

    chatHistory.push({ role: 'model', text: replyText });
    appendMessage('model', replyText);

    // Auto-jump logic for first page reference (either bracketed [Page N: snippet] or loose "Page N")
    const pageMatch = replyText.match(/\[Page\s+(\d+)(?:[\s,;:-]+(.*?)[\s]*?)?\]/i) || replyText.match(/\b(?:Page|page|pg\.?)\s+(\d+)\b/i);
    if (pageMatch && activeManual) {
      const pageNum = parseInt(pageMatch[1], 10);
      let snippet = pageMatch[2] || '';
      // Strip outer quotes from snippet if present
      snippet = snippet.trim().replace(/^["'“`]+|["'”`]+$/g, '');
      setTimeout(() => {
        triggerPdfJump(pageNum, snippet);
      }, 500);
    }

  } catch (error: any) {
    const typingIndicatorEl = document.getElementById('ai-typing-indicator');
    if (typingIndicatorEl) typingIndicatorEl.remove();
    
    appendSystemChat(`Failed to transmit prompt: ${error.message}`, 'Connection Error', true);
  }
}

// Bind chat submission
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const query = chatInput.value.trim();
  if (query) {
    chatInput.value = '';
    askGemini(query);
  }
});

// Bind Suggestion Prompts/Chips
document.querySelectorAll('.suggestion-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const promptText = (chip as HTMLButtonElement).innerText.trim();
    askGemini(promptText);
  });
});


// 6. Generate Maintenance Mind Map (Vis.js)
async function generateSystemsMap() {
  if (!activeManual) {
    appendSystemChat('Please upload an aircraft manual first.', 'Systems Mapper', true);
    return;
  }
  if (!geminiApiKey) {
    appendSystemChat('API Key missing. Enter Gemini API key to run topological analysis.', 'Systems Mapper', true);
    return;
  }

  mindmapLoading.classList.remove('hidden');

  const promptText = `Analyze the following aircraft manual segment and extract its structural subsystem topology, components, and signal/hydraulic/mechanical flow links.
You MUST output ONLY a valid JSON object matching the following structure (do NOT wrap in markdown \`\`\`json blocks, return ONLY the raw JSON text):
{
  "nodes": [
    {"id": "sys_1", "label": "Engine System", "group": "system"},
    {"id": "comp_1", "label": "Fuel Control Unit", "group": "component"}
  ],
  "edges": [
    {"from": "sys_1", "to": "comp_1", "label": "regulates flow"}
  ]
}

- Nodes must have unique 'id', a short 'label' (maximum 2-3 words), and 'group' (must be either "system" or "component").
- Edges must have 'from', 'to', and 'label' (describing relationship or action).
- Extract at least 8 to 15 nodes illustrating subsystems. Keep everything highly relevant to the system mentioned in the manual.
Here is the manual segment:
${activeManual.text.substring(0, 20000)}
  `;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini response error ${response.status}`);
    }

    const data = await response.json();
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    // Parse JSON
    const graphData: GraphData = extractJson(replyText);
    
    // Validate schema basic structures
    if (!graphData.nodes || !graphData.edges) {
      throw new Error('JSON response is missing nodes or edges fields');
    }

    // Destroy active map network if exists
    if (activeNetwork) {
      activeNetwork.destroy();
      activeNetwork = null;
    }

    // Configure Vis.js Network
    const options = {
      nodes: {
        shape: 'dot',
        size: 16,
        font: {
          color: '#f8fafc',
          size: 11,
          face: 'Share Tech Mono'
        },
        borderWidth: 2,
        shadow: {
          enabled: true,
          color: 'rgba(0,0,0,0.5)',
          size: 4
        }
      },
      edges: {
        color: {
          color: 'rgba(245, 158, 11, 0.45)', // Amber light line
          highlight: 'rgba(34, 197, 94, 0.8)', // Neon green highlight
          hover: 'rgba(34, 197, 94, 0.8)'
        },
        font: {
          color: '#cbd5e1',
          size: 9,
          face: 'Share Tech Mono',
          strokeWidth: 0
        },
        arrows: {
          to: { enabled: true, scaleFactor: 0.8 }
        },
        smooth: {
          enabled: true,
          type: 'cubicBezier',
          roundness: 0.5
        }
      },
      groups: {
        system: {
          color: {
            background: '#065f46', // Emerald-800
            border: '#22c55e',     // Emerald-500
            highlight: { background: '#047857', border: '#4ade80' }
          }
        },
        component: {
          color: {
            background: '#78350f', // Amber-900
            border: '#f59e0b',     // Amber-500
            highlight: { background: '#92400e', border: '#fbbf24' }
          }
        }
      },
      physics: {
        stabilization: {
          iterations: 150
        },
        barnesHut: {
          gravitationalConstant: -1800,
          centralGravity: 0.35,
          springLength: 90,
          springConstant: 0.05
        }
      },
      interaction: {
        hover: true,
        tooltipDelay: 200
      }
    };

    const visData = {
      nodes: new vis.DataSet(graphData.nodes),
      edges: new vis.DataSet(graphData.edges)
    };

    activeNetwork = new vis.Network(visContainer, visData, options);
    
    // Set up hover nodes details/click triggers if needed
    appendSystemChat('Successfully rendered system topology mind map.', 'Systems Mapper');
    
  } catch (err: any) {
    appendSystemChat(`Failed to build mind map: ${err.message}`, 'Systems Mapper', true);
  } finally {
    mindmapLoading.classList.add('hidden');
  }
}

generateMapBtn.addEventListener('click', generateSystemsMap);


// 7. Generate Maintenance Action Checklist
async function generateTroubleshootingChecklist() {
  if (!activeManual) {
    appendSystemChat('Please upload an aircraft manual first.', 'Checklist Compiler', true);
    return;
  }
  if (!geminiApiKey) {
    appendSystemChat('API Key missing. Enter Gemini API key to run diagnostic checklist compilation.', 'Checklist Compiler', true);
    return;
  }

  checklistLoading.classList.remove('hidden');

  const promptText = `Generate a troubleshooting maintenance checklist from the following aircraft manual segment. Focus on step-by-step procedures, safety compliance warnings, inspection steps, and verification tasks.
You MUST respond with a JSON array ONLY matching this structure (do NOT wrap in markdown \`\`\`json blocks, return ONLY the raw JSON text):
[
  {"step": 1, "description": "Ensure hydraulic pump switch is set to SHUT", "type": "warning"},
  {"step": 2, "description": "Inspect hydraulic filter block for indicator pin extension", "type": "inspection"},
  {"step": 3, "description": "Verify fluid level reads within green arc on reservoir band", "type": "verification"}
]

- Node types must be exactly either "warning", "inspection", or "verification".
- Descriptions should be concise and clearly specify safety procedures or verification metrics.
- Generate at least 5 to 10 logical diagnostic steps.
Here is the manual segment:
${activeManual.text.substring(0, 20000)}
  `;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini response error ${response.status}`);
    }

    const data = await response.json();
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    // Parse list JSON
    const checklistItems: ChecklistItem[] = extractJson(replyText, true);

    // Render Checklist
    checklistBody.innerHTML = '';
    
    // Title
    const checklistTitle = document.createElement('h3');
    checklistTitle.className = 'text-xs text-amber-500 font-bold uppercase tracking-wider mb-3 pb-1.5 border-b border-slate-800';
    checklistTitle.innerText = `STEPS COMPILED FROM: ${activeManual.name}`;
    checklistBody.appendChild(checklistTitle);

    checklistItems.forEach((item) => {
      const stepDiv = document.createElement('div');
      stepDiv.className = 'flex items-start gap-3 bg-slate-900/35 border border-slate-800/80 p-3 rounded-lg hover:border-slate-800 transition-colors duration-150';
      
      let typeLabel = '';
      let textBorderColor = '';
      if (item.type === 'warning') {
        typeLabel = '<span class="bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono text-[9px] px-1 rounded font-bold">WARNING</span>';
        textBorderColor = 'text-rose-400';
      } else if (item.type === 'inspection') {
        typeLabel = '<span class="bg-blue-500/10 border border-blue-500/20 text-blue-400 font-mono text-[9px] px-1 rounded font-bold">INSPECT</span>';
        textBorderColor = 'text-blue-400';
      } else {
        typeLabel = '<span class="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[9px] px-1 rounded font-bold">VERIFY</span>';
        textBorderColor = 'text-emerald-400';
      }

      stepDiv.innerHTML = `
        <div class="flex items-center h-5 mt-0.5">
          <input 
            type="checkbox" 
            class="checklist-chk w-4 h-4 rounded border-slate-800 bg-slate-950 text-emerald-500 focus:ring-emerald-500 focus:ring-opacity-25 focus:ring-offset-0 focus:ring-1 cursor-pointer accent-emerald-500"
          />
        </div>
        <div class="flex-1 flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <span class="text-[10px] text-slate-500 font-bold font-mono">STEP ${item.step}</span>
            ${typeLabel}
          </div>
          <p class="checklist-desc text-xs text-slate-200 leading-relaxed font-mono ${textBorderColor}">${item.description}</p>
        </div>
      `;

      // Click handler to toggle styling
      const checkbox = stepDiv.querySelector('.checklist-chk') as HTMLInputElement;
      const desc = stepDiv.querySelector('.checklist-desc') as HTMLParagraphElement;
      
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          desc.classList.remove(textBorderColor);
          desc.classList.add('line-through', 'text-slate-500');
        } else {
          desc.classList.remove('line-through', 'text-slate-500');
          desc.classList.add(textBorderColor);
        }
      });

      checklistBody.appendChild(stepDiv);
    });

    appendSystemChat('Successfully compiled and formatted troubleshooting action checklist.', 'Checklist Compiler');

  } catch (err: any) {
    appendSystemChat(`Failed to compile checklist: ${err.message}`, 'Checklist Compiler', true);
  } finally {
    checklistLoading.classList.add('hidden');
  }
}

generateChecklistBtn.addEventListener('click', generateTroubleshootingChecklist);

// Click listener for PDF page jumps
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const jumpBtn = target.closest('.pdf-jump-btn') as HTMLButtonElement;
  if (jumpBtn && activeManual) {
    const pageStr = jumpBtn.getAttribute('data-page');
    const snippetStr = jumpBtn.getAttribute('data-snippet');
    if (pageStr) {
      triggerPdfJump(parseInt(pageStr, 10), snippetStr ? decodeURIComponent(snippetStr) : '');
    }
  }
});

// Trigger PDF jump and highlight search text
function triggerPdfJump(page: number, snippet: string = '') {
  if (!activeManual) return;
  
  // Switch to Manual Viewer Tab
  activeTab = 'viewer';
  updateTabDisplay();

  // Mobile: Switch mobile view to workspace
  activeMobileView = 'workspace';
  updateMobileViewDisplay();
  
  // Create hash parameters
  let hash = `page=${page}`;
  if (snippet) {
    hash += `&search=${encodeURIComponent(snippet)}`;
  }
  
  const manualUrl = activeManual.url;

  // Update PDF iframe src to force reload/jump
  // By temporarily setting it to about:blank we force the native PDF viewer to process the hash navigation
  pdfViewerFrame.src = 'about:blank';
  setTimeout(() => {
    pdfViewerFrame.src = `${manualUrl}#${hash}`;
  }, 50);
  
  // Log message in cockpit terminal
  appendSystemChat(`Auto-navigated view panel to Page ${page}${snippet ? ` searching for "${snippet}"` : ''}.`, 'HUD Nav Control');
}

// Start Telemetry Tips rotator on launch
startTipRotator();
