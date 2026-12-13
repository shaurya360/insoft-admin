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

    document.getElementById('out-tc-delivery').innerText = deliveryText;
    document.getElementById('out-tc-payment').innerText = paymentText;
    document.getElementById('out-tc-validity').innerText = validityDays;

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

function downloadPDF() {
    generatePreview();
    const element = document.getElementById('print-area');
    const appContainer = document.getElementById('app-container');

    // Save the current serial number to localStorage on download
    const refVal = document.getElementById('refNo').value;
    const parts = refVal.split('/');
    const currentSerial = parts[parts.length - 1];

    if (!isNaN(currentSerial)) {
        localStorage.setItem('insoft_last_serial', parseInt(currentSerial, 10));
    }

    appContainer.style.display = 'none';
    window.scrollTo(0, 0);

    const opt = {
        margin:       10,
        filename:     `${document.getElementById('docType').value.replace(' ', '_')}_${refVal.replace(/\//g, '-')}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(element).save().then(() => {
        appContainer.style.display = 'block';
    });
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
