let itemCount = 0;

window.onload = () => {
    const today = new Date();
    document.getElementById('docDate').value = today.toISOString().split('T')[0];

    // Auto-increment serial number starting from 001
    let lastSerial = localStorage.getItem('insoft_last_serial');
    let nextSerialNum = lastSerial ? parseInt(lastSerial) + 1 : 1;
    let paddedSerial = String(nextSerialNum).padStart(3, '0');

    document.getElementById('refNo').value = `INS/${today.getFullYear()}/${paddedSerial}`;

    addItem();
    toggleDeliveryFields();
    togglePaymentFields();
    generatePreview();
};

function toggleDeliveryFields() {
    const type = document.getElementById('tc-delivery-type').value;
    const daysGroup = document.getElementById('tc-delivery-days-group');
    const customGroup = document.getElementById('tc-delivery-custom-group');

    if (type === 'Custom') {
        daysGroup.style.display = 'none';
        customGroup.style.display = 'flex';
    } else {
        daysGroup.style.display = 'flex';
        customGroup.style.display = 'none';
    }
}

function togglePaymentFields() {
    const type = document.getElementById('tc-payment-type').value;
    const daysGroup = document.getElementById('tc-payment-days-group');
    const customGroup = document.getElementById('tc-payment-custom-group');

    daysGroup.style.display = 'none';
    customGroup.style.display = 'none';

    if (type === 'Days from delivery') {
        daysGroup.style.display = 'flex';
    } else if (type === 'Custom') {
        customGroup.style.display = 'flex';
    }
}

function formatCurrency(num) {
    return "₹" + parseFloat(num).toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
}

function formatDate(dateInput) {
    if (!dateInput) return "";
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateInput).toLocaleDateString('en-US', options);
}

function addItem() {
    itemCount++;
    const container = document.getElementById('items-container');

    const row = document.createElement('div');
    row.className = 'input-row';
    row.id = `row-${itemCount}`;

    row.innerHTML = `
        <div class="input-group large" style="margin-bottom:0;">
            <label>Product Description</label>
            <input type="text" class="item-name" placeholder="e.g. MacBook Air 13&quot;">
        </div>
        <div class="input-group" style="margin-bottom:0;">
            <label>Qty</label>
            <input type="number" class="item-qty" value="1" min="1">
        </div>
        <div class="input-group" style="margin-bottom:0;">
            <label>Price (Ex. GST)</label>
            <input type="number" class="item-exgst" placeholder="0.00">
        </div>
        <div class="input-group" style="margin-bottom:0;">
            <label>Price (Inc. GST)</label>
            <input type="number" class="item-incgst" placeholder="0.00">
        </div>
        <button class="btn-remove">X</button>
    `;
    const id = itemCount;
    row.querySelector('.btn-remove').addEventListener('click', () => removeItem(id));
    container.appendChild(row);
}

function removeItem(id) {
    const row = document.getElementById(`row-${id}`);
    row.remove();
    generatePreview();
}

function calculateGST(element, type) {
    const row = element.closest('.input-row');
    const exInput = row.querySelector('.item-exgst');
    const incInput = row.querySelector('.item-incgst');

    if (type === 'ex') {
        const exValue = parseFloat(exInput.value);
        if (!isNaN(exValue)) {
            incInput.value = (exValue * 1.18).toFixed(2);
        } else {
            incInput.value = '';
        }
    } else if (type === 'inc') {
        const incValue = parseFloat(incInput.value);
        if (!isNaN(incValue)) {
            exInput.value = (incValue / 1.18).toFixed(2);
        } else {
            exInput.value = '';
        }
    }
    generatePreview();
}

const termFields = document.getElementById('term-lines');
const standardTerms = ['GST', 'Delivery', 'Payment', 'Validity'];
const termControls = [[], ['tc-delivery-type','tc-delivery','tc-delivery-custom'],
    ['tc-payment-type','tc-payment-days','tc-payment-custom'], ['tc-validity']];
let termId = 0;

function appendTerm(index, saved = {}) {
    const standard = index < standardTerms.length;
    const row = document.createElement('div');
    row.className = 'term-line';
    const tools = document.createElement('div');
    tools.className = 'term-tools';
    const label = document.createElement('label');
    const input = document.createElement('textarea');
    input.rows = 2;
    input.id = 'term-' + ++termId;
    input.value = typeof saved?.text === 'string' ? saved.text : '';
    input.placeholder = 'e.g. Warranty: One year from the date of delivery';
    label.htmlFor = input.id;
    label.textContent = standard ? standardTerms[index] : 'Custom term';
    tools.append(label);
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Use default';
    const remove = document.createElement('button');
    remove.type = 'button';
    tools.append(remove);
    row.append(tools, input);
    termFields.append(row);

    function mode(automatic, removed) {
        row.dataset.automatic = String(automatic);
        input.hidden = removed;
        reset.hidden = automatic || removed;
        remove.textContent = removed ? 'Restore' : 'Remove';
        remove.classList.toggle('remove-term', !removed);
        for (const id of termControls[index] || []) {
            document.getElementById(id).disabled = removed || !automatic;
        }
    }
    if (standard) tools.insertBefore(reset, remove);
    mode(standard && typeof saved?.text !== 'string', standard && saved?.removed === true);
    input.addEventListener('input', () => {
        mode(false, false);
        generatePreview();
    });
    reset.onclick = () => {
        mode(true, false);
        termFields.dispatchEvent(new Event('change', { bubbles: true }));
    };
    remove.onclick = () => {
        if (standard) mode(row.dataset.automatic === 'true', !input.hidden);
        else row.remove();
        termFields.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return input;
}

function loadTermLines(lines) {
    termFields.replaceChildren();
    const saved = Array.isArray(lines) ? lines : [];
    for (let i = 0; i < Math.max(standardTerms.length, saved.length); i++) appendTerm(i, saved[i]);
}

function readTermLines() {
    return Array.from(termFields.children, row => {
        const input = row.querySelector('textarea');
        return { text: row.dataset.automatic === 'true' ? null : input.value, removed: input.hidden };
    });
}

function renderTermLines(defaults) {
    const block = document.querySelector('#print-area .terms');
    block.querySelectorAll('p').forEach(p => p.remove());
    let number = 0;
    Array.from(termFields.children).forEach((row, index) => {
        const input = row.querySelector('textarea');
        const automatic = row.dataset.automatic === 'true';
        if (automatic) input.value = defaults[index];
        if (index === 3) document.getElementById('out-valid').parentElement.hidden = input.hidden || !automatic;
        if (input.hidden || !input.value.trim()) return;
        const p = document.createElement('p');
        p.textContent = ++number + '. ' + input.value.trim();
        block.append(p);
    });
    block.hidden = !number;
}

loadTermLines();
termFields.addEventListener('change', generatePreview);
document.getElementById('add-term').onclick = () => {
    appendTerm(termFields.children.length).focus();
    termFields.dispatchEvent(new Event('change', { bubbles: true }));
};

function generatePreview() {
    const cName = document.getElementById('clientName').value.trim();
    const cAddress = document.getElementById('clientAddress').value.trim();
    const clientBlock = document.getElementById('out-client-block');
    const nameEl = document.getElementById('out-client-name');
    const addressEl = document.getElementById('out-client-address');

    const docType = document.getElementById('docType').value;
    document.getElementById('out-doctitle').innerText = docType;

    if (docType === 'PURCHASE ORDER') {
        document.getElementById('out-greeting-text').innerText = "Please process the following order items as per our commercial terms:";
    } else {
        document.getElementById('out-greeting-text').innerText = "Thank you for your interest in our services. Based on our discussions, please find our commercial proposal below:";
    }

    if (cName === "" && cAddress === "") {
        clientBlock.style.display = 'none';
    } else {
        clientBlock.style.display = 'block';
        nameEl.innerText = cName;
        nameEl.style.display = cName ? 'block' : 'none';
        addressEl.innerText = cAddress;
        addressEl.style.display = cAddress ? 'block' : 'none';
    }

    const docDateValue = document.getElementById('docDate').value;
    const validityDays = parseInt(document.getElementById('tc-validity').value) || 0;

    let validDateFormatted = "";
    if (docDateValue) {
        const calculatedDate = new Date(docDateValue);
        calculatedDate.setDate(calculatedDate.getDate() + validityDays);
        validDateFormatted = formatDate(calculatedDate);
    }

    document.getElementById('out-ref').innerText = document.getElementById('refNo').value;
    document.getElementById('out-date').innerText = formatDate(docDateValue);
    document.getElementById('out-valid').innerText = validDateFormatted;

    // Delivery Terms Logic
    const deliveryType = document.getElementById('tc-delivery-type').value;
    let deliveryText = "";
    if (deliveryType === 'Custom') {
        deliveryText = document.getElementById('tc-delivery-custom').value.trim() || "As mutually agreed";
    } else {
        const deliveryDays = document.getElementById('tc-delivery').value || 1;
        deliveryText = `${deliveryDays} day(s) from the date of Purchase Order`;
    }

    // Payment Terms Logic
    const paymentType = document.getElementById('tc-payment-type').value;
    let paymentText = paymentType;
    if (paymentType === 'Days from delivery') {
        const payDays = document.getElementById('tc-payment-days').value || 15;
        paymentText = `${payDays} Days from delivery`;
    } else if (paymentType === 'Custom') {
        paymentText = document.getElementById('tc-payment-custom').value.trim() || "As mutually agreed";
    }

    renderTermLines([
        'GST: Inclusive (18%)',
        'Delivery Time: ' + deliveryText,
        'Payment Terms: ' + paymentText,
        'Quotation Validity: ' + validityDays + ' Days from the date of issue'
    ]);

    const rows = document.querySelectorAll('.input-row');
    const tableBody = document.getElementById('table-body');
    tableBody.innerHTML = "";

    let subtotal = 0;

    rows.forEach((row, index) => {
        const name = row.querySelector('.item-name').value || "Item " + (index + 1);
        const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
        const exGst = parseFloat(row.querySelector('.item-exgst').value) || 0;

        const totalItemAmountExGst = exGst * qty;
        subtotal += totalItemAmountExGst;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="text-center">${index + 1}</td>
            <td></td>
            <td class="text-center">${qty}</td>
            <td class="text-right">${formatCurrency(exGst)}</td>
            <td class="text-right">${formatCurrency(totalItemAmountExGst)}</td>
        `;
        tr.cells[1].textContent = name;
        tableBody.appendChild(tr);
    });

    const gstAmount = subtotal * 0.18;
    const grandTotal = subtotal + gstAmount;

    document.getElementById('out-subtotal').innerText = formatCurrency(subtotal);
    document.getElementById('out-gst').innerText = formatCurrency(gstAmount);
    document.getElementById('out-grandtotal').innerText = formatCurrency(grandTotal);
}

// Measure at the same width used for rendering. Leave room for the A4 page footer.
function quotationSheets(source) {
    const maxHeight = 1000;
    const stage = document.createElement('div');
    stage.style.cssText = 'position:absolute;left:-10000px;top:0;width:700px';
    document.body.append(stage);
    const sheets = [];
    const original = source.querySelector('.quotation-table');
    let sheet, table;
    function newSheet() {
        sheet = document.createElement('div');
        sheet.className = 'pdf-sheet';
        if (!sheets.length) {
            for (const part of source.querySelectorAll('.header-container,.client-info,.greeting')) {
                sheet.append(part.cloneNode(true));
            }
        } else {
            const bar = document.createElement('div');
            bar.className = 'pdf-continuation';
            const title = document.createElement('span');
            title.textContent = source.querySelector('#out-doctitle').textContent + ' (continued)';
            const ref = document.createElement('span');
            ref.textContent = source.querySelector('#out-ref').textContent;
            bar.append(title, ref);
            sheet.append(bar);
        }
        stage.append(sheet);
        sheets.push(sheet);
    }
    function addTable() {
        table = original.cloneNode(false);
        table.append(original.tHead.cloneNode(true));
        table.createTBody();
        sheet.append(table);
    }
    const fits = () => sheet.offsetHeight <= maxHeight;
    function splitText(cell) {
        const chars = Array.from(cell.textContent);
        let low = 0, high = chars.length - 1;
        while (low < high) {
            const mid = Math.ceil((low + high) / 2);
            cell.textContent = chars.slice(0, mid).join('');
            if (fits()) low = mid;
            else high = mid - 1;
        }
        if (!low) throw new Error('Text is too tall to print.');
        const boundary = chars.lastIndexOf(' ', low);
        if (boundary > low / 2) low = boundary + 1;
        cell.textContent = chars.slice(0, low).join('');
        return chars.slice(low).join('');
    }
    try {
        newSheet();
        addTable();
        const rows = Array.from(original.tBodies[0].rows);
        const totals = original.tFoot.cloneNode(true);
        rows.forEach((item, i) => {
            let row = item.cloneNode(true);
            const last = i === rows.length - 1;
            table.tBodies[0].append(row);
            if (last) table.append(totals);
            if (fits()) return;

            // Move a whole row first, reserving the totals with the last item.
            row.remove();
            if (last) totals.remove();
            if (!table.tBodies[0].rows.length) table.remove();
            newSheet();
            addTable();
            table.tBodies[0].append(row);
            if (last) table.append(totals);

            // Only an item taller than a fresh page needs a description split.
            while (!fits()) {
                if (last) totals.remove();
                const cell = row.cells[1];
                const remainder = splitText(cell);
                row = row.cloneNode(true);
                row.cells[1].textContent = remainder;
                for (const n of [0, 2, 3, 4]) row.cells[n].textContent = '';
                newSheet();
                addTable();
                table.tBodies[0].append(row);
                if (last) table.append(totals);
            }
        });
        if (!rows.length) table.append(totals);
        const terms = source.querySelector('.terms').cloneNode(true);
        const sign = source.querySelector('.sign-off').cloneNode(true);
        // Keep the closing section intact whenever it fits on one sheet.
        sheet.append(terms, sign);
        if (!fits()) sheet.classList.add('compact');
        if (!fits()) {
            sheet.classList.remove('compact');
            newSheet();
            sheet.append(terms, sign);
            if (!fits()) {
                sign.remove();
                if (!fits()) {
                    let section = terms;
                    const paragraphs = [...terms.querySelectorAll('p')];
                    paragraphs.forEach(p => p.remove());
                    function continueTerms() {
                        newSheet();
                        section = terms.cloneNode(false);
                        const title = document.createElement('h3');
                        title.textContent = 'Terms & Conditions (continued)';
                        section.append(title);
                        sheet.append(section);
                    }
                    for (const paragraph of paragraphs) {
                        section.append(paragraph);
                        if (!fits() && section.childElementCount > 2) {
                            continueTerms();
                            section.append(paragraph);
                        }
                        let part = paragraph;
                        while (!fits()) {
                            const remainder = splitText(part);
                            continueTerms();
                            part = document.createElement('p');
                            part.textContent = remainder;
                            section.append(part);
                        }
                    }
                }
                sheet.append(sign);
                if (!fits()) {
                    newSheet();
                    sheet.append(sign);
                }
            }
        }
        // Oversized free-form terms or addresses must never be silently cropped.
        for (const page of sheets) {
            if (page.offsetHeight > maxHeight) throw new Error('Shorten the address or custom terms to fit A4.');
            page.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        }
        return sheets;
    } finally {
        stage.remove();
    }
}

async function quotationPDF(element) {
    await document.fonts.ready;
    await Promise.all(Array.from(element.querySelectorAll('img'), img => img.decode().catch(() => {})));
    const sheets = quotationSheets(element);
    const options = {
        margin: 10,
        pagebreak: { mode: [] },
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    // One bounded canvas per page also avoids mobile canvas height limits.
    const pdf = await html2pdf().set(options).from(sheets[0]).toPdf().get('pdf');
    for (const sheet of sheets.slice(1)) {
        const canvas = await html2pdf().set(options).from(sheet).toCanvas().get('canvas');
        pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 10, 10, 190, 190 * canvas.height / canvas.width);
        canvas.width = canvas.height = 0;
    }
    if (sheets.length > 1) {
        pdf.setFontSize(9);
        pdf.setTextColor(90);
        for (let n = 1; n <= sheets.length; n++) {
            pdf.setPage(n);
            pdf.text('Page ' + n + ' of ' + sheets.length, 195, 287, { align: 'right' });
        }
    }
    return pdf;
}

async function downloadPDF() {
    generatePreview();
    const ref = document.getElementById('refNo').value;
    const type = document.getElementById('docType').value;
    const app = document.getElementById('app-container');
    const display = app.style.display;
    app.style.display = 'none';
    try {
        const pdf = await quotationPDF(document.getElementById('print-area'));
        pdf.save(type.replace(' ', '_') + '_' + ref.replaceAll('/', '-') + '.pdf');
        const serial = ref.split('/').pop();
        if (/^\d+$/.test(serial)) localStorage.setItem('insoft_last_serial', parseInt(serial, 10));
    } finally {
        app.style.display = display;
    }
}

const editor = document.getElementById('app-container');
editor.addEventListener('input', ({ target }) => {
    if (target.matches('.item-exgst')) calculateGST(target, 'ex');
    else if (target.matches('.item-incgst')) calculateGST(target, 'inc');
    else if (target.matches('input')) generatePreview();
});
editor.addEventListener('change', ({ target }) => {
    if (target.id === 'tc-delivery-type') toggleDeliveryFields();
    if (target.id === 'tc-payment-type') togglePaymentFields();
    if (target.matches('select')) generatePreview();
});
editor.querySelector('.btn-add').addEventListener('click', addItem);
editor.querySelector('.btn-preview').addEventListener('click', generatePreview);
editor.querySelector('.btn-print').addEventListener('click', () => window.print());
editor.querySelector('.btn-pdf').addEventListener('click', () => window.downloadPDF());
