// --- Глобальное Состояние и Хранилища ---
let blocks = []; 
let connections = []; 
let currentId = 0;

const MAX_INPUTS = 4;
const MAX_OUTPUTS = 3; // НОВОЕ ОГРАНИЧЕНИЕ

// Состояние для рисования линии
let isConnecting = false;
let startPort = null;
let currentLine = null;

const workspace = document.getElementById('workspace');
const connectionLayer = document.getElementById('connection-layer');
const trashCan = document.getElementById('trash-can');

const addInputButton = document.getElementById('add-input');
const addOutputButton = document.getElementById('add-output'); // ССЫЛКА НА КНОПКУ OUTPUT


// --- HTML и Логические Функции Вентилей ---

// Элемент для отображения счетчика Входов (из предыдущей версии)
const inputCounter = document.createElement('div');
inputCounter.id = 'input-counter';
document.getElementById('sidebar').insertBefore(inputCounter, addInputButton);

// Элемент для отображения счетчика Выходов (НОВЫЙ)
const outputCounter = document.createElement('div');
outputCounter.id = 'output-counter';
document.getElementById('sidebar').insertBefore(outputCounter, addOutputButton);


const gateFunctions = {
    'OR': (a, b) => a || b,
    'AND': (a, b) => a && b,
    'NOT': (a) => !a,
    'INPUT': (val) => val,
    'OUTPUT': (a) => a
};

// --- Вспомогательные функции для SVG и Обновления ---

/**
 * Обновляет текст счетчика и состояние кнопки 'Вход'.
 */
function updateInputCounter() {
    const currentInputCount = blocks.filter(b => b.type === 'INPUT').length;
    const available = MAX_INPUTS - currentInputCount;
    inputCounter.textContent = `Входов доступно: ${available} / ${MAX_INPUTS}`;

    if (available <= 0) {
        addInputButton.disabled = true;
        addInputButton.textContent = 'Вход (Максимум)';
    } else {
        addInputButton.disabled = false;
        addInputButton.textContent = 'Вход (A/B/C)';
    }
}

/**
 * Обновляет текст счетчика и состояние кнопки 'Выход'. (НОВЫЙ)
 */
function updateOutputCounter() {
    const currentOutputCount = blocks.filter(b => b.type === 'OUTPUT').length;
    const available = MAX_OUTPUTS - currentOutputCount;
    outputCounter.textContent = `Выходов доступно: ${available} / ${MAX_OUTPUTS}`;

    if (available <= 0) {
        addOutputButton.disabled = true;
        addOutputButton.textContent = 'Выход (Максимум)';
    } else {
        addOutputButton.disabled = false;
        addOutputButton.textContent = 'Выход (Z)';
    }
}


/**
 * Перерисовывает все линии соединений и добавляет обработчики кликов.
 */
function updateConnections() {
    connectionLayer.innerHTML = ''; 

    connections.forEach((conn, index) => {
        const fromBlock = document.getElementById(`block-${conn.from.block}`);
        const toBlock = document.getElementById(`block-${conn.to.block}`);

        if (!fromBlock || !toBlock) return; 

        const fromPort = fromBlock.querySelector(`.output-port[data-port-id="${conn.from.port}"]`);
        const toPort = toBlock.querySelector(`.input-port[data-port-id="${conn.to.port}"]`);

        if (!fromPort || !toPort) return; 

        const startPos = getPortPosition(fromPort);
        const endPos = getPortPosition(toPort);

        const line = document.createElementNS("http://www.w3.org/2000/svg", 'line');
        line.classList.add('connection-line');
        line.setAttribute('x1', startPos.x);
        line.setAttribute('y1', startPos.y);
        line.setAttribute('x2', endPos.x);
        line.setAttribute('y2', endPos.y);
        line.dataset.connIndex = index;

        line.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(e.target.dataset.connIndex);
            
            connections.splice(idx, 1);
            
            updateAll();
        });

        connectionLayer.appendChild(line);
    });
}

/**
 * Главная функция обновления, вызываемая при любом изменении схемы.
 */
function updateAll() {
    updateConnections();
    updateCircuitVisuals();
    calculateTruthTable();
    updateInputCounter(); 
    updateOutputCounter(); // ОБНОВЛЯЕМ НОВЫЙ СЧЕТЧИК
}

function getPortPosition(portElement) {
    const rect = portElement.getBoundingClientRect();
    const workspaceRect = workspace.getBoundingClientRect();
    return {
        x: rect.left + rect.width / 2 - workspaceRect.left + workspace.scrollLeft,
        y: rect.top + rect.height / 2 - workspaceRect.top + workspace.scrollTop
    };
}

function drawConnection(e) {
    if (currentLine) {
        const workspaceRect = workspace.getBoundingClientRect();
        currentLine.setAttribute('x2', e.clientX - workspaceRect.left);
        currentLine.setAttribute('y2', e.clientY - workspaceRect.top);
    }
}

function cancelConnection() {
    isConnecting = false;
    startPort = null;
    if (currentLine) {
        currentLine.remove();
        currentLine = null;
    }
    document.removeEventListener('mousemove', drawConnection);
    document.removeEventListener('mouseup', cancelConnection);
}
// -----------------------------------------------------------------


// --- Визуальное Обновление и Переключение Состояния ---

function updateBlockVisualState(blockId, calculatedValue = null) {
    const blockData = blocks.find(b => b.id === blockId);
    if (!blockData) return;
    const element = document.getElementById(`block-${blockId}`);
    if (!element) return;

    let value;
    if (blockData.type === 'INPUT') {
        value = blockData.state;
    } else if (blockData.type === 'OUTPUT') {
        value = calculatedValue !== null ? calculatedValue : false; 
    } else {
        return;
    }

    element.classList.remove('state-0', 'state-1');
    element.classList.add(value ? 'state-1' : 'state-0');
}

function updateCircuitVisuals() {
    const currentInputValues = {};
    blocks.filter(b => b.type === 'INPUT').forEach(b => {
        currentInputValues[b.inputName] = b.state;
    });

    blocks.filter(b => b.type === 'OUTPUT').forEach(outputBlock => {
        let outputValue = false;
        
        const connectionToZ = connections.find(conn => 
            conn.to.block === outputBlock.id && conn.to.port === 0
        );

        if (connectionToZ) {
            const sourceBlock = blocks.find(b => b.id === connectionToZ.from.block);
            outputValue = evaluateBlock(sourceBlock, currentInputValues);
        }

        updateBlockVisualState(outputBlock.id, outputValue);
    });
}

function setupInputToggle(blockElement, blockId, type) {
    if (type !== 'INPUT') return;

    blockElement.addEventListener('click', (e) => {
        if (e.target.classList.contains('input-port') || e.target.classList.contains('output-port')) {
            return;
        }

        const blockData = blocks.find(b => b.id === blockId);
        if (blockData) {
            blockData.state = !blockData.state;
            updateBlockVisualState(blockId);
            
            updateCircuitVisuals(); 
            calculateTruthTable();
        }
    });
}


// --- Создание и Удаление Блоков ---

function deleteBlock(blockId) {
    const element = document.getElementById(`block-${blockId}`);
    if (element) {
        element.remove();
    }

    blocks = blocks.filter(b => b.id !== blockId);
    connections = connections.filter(conn => 
        conn.from.block !== blockId && conn.to.block !== blockId
    );
    
    updateAll(); 
}

function createBlock(type) {
    
    // ПРОВЕРКА ЛИМИТА INPUT
    const currentInputCount = blocks.filter(b => b.type === 'INPUT').length;
    if (type === 'INPUT' && currentInputCount >= MAX_INPUTS) {
        alert(`Невозможно добавить более ${MAX_INPUTS} входных блоков.`);
        return;
    }

    // НОВАЯ ПРОВЕРКА ЛИМИТА OUTPUT
    const currentOutputCount = blocks.filter(b => b.type === 'OUTPUT').length;
    if (type === 'OUTPUT' && currentOutputCount >= MAX_OUTPUTS) {
        alert(`Невозможно добавить более ${MAX_OUTPUTS} выходных блоков.`);
        return;
    }

    const id = currentId++;
    const blockElement = document.createElement('div');
    blockElement.className = `logic-block ${type.toLowerCase()}-gate`;
    blockElement.id = `block-${id}`;
    blockElement.dataset.type = type;

    let htmlContent = `<span>${type}</span>`;
    let blockData = { id: id, type: type, inputs: [], outputs: [{ portId: 0, connectedTo: null, value: false }] };

    if (type === 'OR' || type === 'AND') {
        htmlContent = `
            <div class="input-port" data-port-id="0" style="top: 15px;"></div>
            <div class="input-port" data-port-id="1" style="top: 55px;"></div>
            <span>${type}</span>
            <div class="output-port" data-port-id="0" style="top: 35px;"></div>
        `;
        blockData.inputs = [{ portId: 0 }, { portId: 1 }];
    } else if (type === 'NOT') {
        htmlContent = `
            <div class="input-port" data-port-id="0" style="top: 15px;"></div>
            <span>${type}</span>
            <div class="output-port" data-port-id="0" style="top: 15px;"></div>
        `;
        blockData.inputs = [{ portId: 0 }];
    } else if (type === 'INPUT') {
        
        // Логика именования: заполнение пробелов
        const usedInputNames = blocks.filter(b => b.type === 'INPUT').map(b => b.inputName);
        let inputName = '';
        
        for (let i = 0; i < MAX_INPUTS; i++) {
            const potentialName = String.fromCharCode(65 + i); // 'A', 'B', 'C', 'D'
            if (!usedInputNames.includes(potentialName)) {
                inputName = potentialName;
                break;
            }
        }
        
        htmlContent = `<span>${type} (${inputName})</span><div class="output-port" data-port-id="0" style="top: 10px;"></div>`;
        blockElement.classList.add('io-block');
        blockData.inputName = inputName; 
        blockData.state = false;
    } else if (type === 'OUTPUT') {
        htmlContent = `<div class="input-port" data-port-id="0" style="top: 10px;"></div><span>${type} (Z)</span>`;
        blockElement.classList.add('io-block');
        blockData.outputs = []; 
        blockData.inputs = [{ portId: 0 }];
    }

    blockElement.innerHTML = htmlContent;
    blockElement.style.left = '100px';
    blockElement.style.top = '100px';

    workspace.appendChild(blockElement);
    blocks.push(blockData);

    updateBlockVisualState(id);
    
    updateAll(); 

    makeDraggable(blockElement);
    setupPortInteraction(blockElement, id);
    setupInputToggle(blockElement, id, type); 
}

// Привязка создания блоков к кнопкам
document.getElementById('add-input').addEventListener('click', () => createBlock('INPUT'));
document.getElementById('add-or').addEventListener('click', () => createBlock('OR'));
document.getElementById('add-and').addEventListener('click', () => createBlock('AND'));
document.getElementById('add-not').addEventListener('click', () => createBlock('NOT'));
document.getElementById('add-output').addEventListener('click', () => createBlock('OUTPUT'));


// --- Логика Перетаскивания и Соединения ---

function makeDraggable(element) {
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    const blockId = parseInt(element.id.split('-')[1]);
    
    element.onmousedown = dragMouseDown;

    function dragMouseDown(e) {
        if (e.target.classList.contains('input-port') || e.target.classList.contains('output-port')) {
            return;
        }
        e = e || window.event;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;
        document.onmouseup = closeDragElement;
        document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
        e = e || window.event;
        e.preventDefault();
        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;
        pos3 = e.clientX;
        pos4 = e.clientY;
        element.style.top = (element.offsetTop - pos2) + "px";
        element.style.left = (element.offsetLeft - pos1) + "px";
        
        updateConnections();
        updateCircuitVisuals(); 
    }

    function closeDragElement(e) {
        document.onmouseup = null;
        document.onmousemove = null;

        const trashRect = trashCan.getBoundingClientRect();
        const blockRect = element.getBoundingClientRect();

        if (blockRect.bottom > trashRect.top) {
            deleteBlock(blockId);
        }
    }
}


function setupPortInteraction(blockElement, blockId) {
    // 1. Старт Соединения (Выходные Порты)
    blockElement.querySelectorAll('.output-port').forEach(port => {
        port.addEventListener('mousedown', (e) => {
            e.stopPropagation(); 
            if (isConnecting) {
                cancelConnection();
            }

            isConnecting = true;
            startPort = {
                blockId: blockId,
                portId: parseInt(port.dataset.portId),
                element: port,
                type: 'output'
            };
            
            const pos = getPortPosition(port);
            currentLine = document.createElementNS("http://www.w3.org/2000/svg", 'line');
            currentLine.setAttribute('stroke', 'gray');
            currentLine.setAttribute('stroke-width', 2);
            currentLine.setAttribute('x1', pos.x);
            currentLine.setAttribute('y1', pos.y);
            currentLine.setAttribute('x2', pos.x);
            currentLine.setAttribute('y2', pos.y);
            currentLine.classList.add('temp-line');
            connectionLayer.appendChild(currentLine);

            document.addEventListener('mousemove', drawConnection);
            document.addEventListener('mouseup', cancelConnection);
        });
    });

    // 2. Завершение Соединения (Входные Порты)
    blockElement.querySelectorAll('.input-port').forEach(port => {
        port.addEventListener('mouseup', (e) => {
            e.stopPropagation();
            if (isConnecting && startPort && startPort.type === 'output') {
                const endBlockId = blockId;
                const endPortId = parseInt(port.dataset.portId);

                if (startPort.blockId === endBlockId) {
                    cancelConnection();
                    return;
                }

                // Удаляем старое соединение, если оно уже есть
                const existingIndex = connections.findIndex(conn => 
                    conn.to.block === endBlockId && conn.to.port === endPortId
                );
                if (existingIndex !== -1) {
                    connections.splice(existingIndex, 1);
                }
                
                // Добавляем новое
                connections.push({
                    from: { block: startPort.blockId, port: startPort.portId },
                    to: { block: endBlockId, port: endPortId }
                });

                isConnecting = false;
                startPort = null;
                currentLine.remove();
                currentLine = null;
                
                document.removeEventListener('mousemove', drawConnection);
                document.removeEventListener('mouseup', cancelConnection);
                
                updateAll(); 
            }
        });
    });
}


// --- Расчет Таблицы Истинности ---

document.getElementById('calculate').addEventListener('click', calculateTruthTable);

/**
 * Рекурсивно вычисляет значение выхода для данного блока.
 */
function evaluateBlock(block, inputValues, visited = new Set()) {
    const blockKey = `${block.id}`;
    if (visited.has(blockKey)) {
        return false;
    }
    visited.add(blockKey);

    if (block.type === 'INPUT') {
        return inputValues[block.inputName];
    }

    const inputValuesForGate = [];

    block.inputs.forEach(inputPort => {
        const connection = connections.find(conn => 
            conn.to.block === block.id && conn.to.port === inputPort.portId
        );

        if (connection) {
            const sourceBlock = blocks.find(b => b.id === connection.from.block);
            const sourceValue = evaluateBlock(sourceBlock, inputValues, new Set(visited)); 
            inputValuesForGate.push(sourceValue);
        } else {
            inputValuesForGate.push(false);
        }
    });

    return gateFunctions[block.type](...inputValuesForGate);
}

/**
 * Генерирует и отображает таблицу истинности.
 */
function calculateTruthTable() {
    const inputBlocks = blocks.filter(b => b.type === 'INPUT').sort((a, b) => a.inputName.localeCompare(b.inputName));
    const outputBlocks = blocks.filter(b => b.type === 'OUTPUT');
    const numInputs = inputBlocks.length;

    const numRows = Math.pow(2, numInputs);
    const tableHead = document.querySelector('#truth-table thead tr');
    const tableBody = document.querySelector('#truth-table tbody');

    tableHead.innerHTML = '';
    tableBody.innerHTML = '';

    const inputNames = inputBlocks.map(b => b.inputName);
    const outputNames = outputBlocks.map((_, i) => `Z${i + 1}`);

    [...inputNames, ...outputNames].forEach(name => {
        const th = document.createElement('th');
        th.textContent = name;
        tableHead.appendChild(th);
    });

    if (numInputs === 0) return;

    for (let i = 0; i < numRows; i++) {
        const row = document.createElement('tr');
        const inputValues = {};
        const bitString = i.toString(2).padStart(numInputs, '0');

        inputNames.forEach((name, idx) => {
            const value = bitString[idx] === '1';
            inputValues[name] = value; 
            const td = document.createElement('td');
            td.textContent = value ? 1 : 0;
            row.appendChild(td);
        });

        outputBlocks.forEach(outputBlock => {
            let outputValue = false;
            
            const connectionToZ = connections.find(conn => 
                conn.to.block === outputBlock.id && conn.to.port === 0
            );

            if (connectionToZ) {
                const sourceBlock = blocks.find(b => b.id === connectionToZ.from.block);
                outputValue = evaluateBlock(sourceBlock, inputValues);
            }

            const td = document.createElement('td');
            td.textContent = outputValue ? 1 : 0;
            row.appendChild(td);
        });

        tableBody.appendChild(row);
    }
}

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', () => {
    updateAll(); // Вызываем updateAll для инициализации счетчиков и таблицы
});