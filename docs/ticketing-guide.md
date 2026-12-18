# Ticket sales: orders and refunds

A guide for the people who look after C58's ticket sales. Setting up tickets for an event is in the CMS Guide in Studio (**Selling tickets**). Scanning on the night is in the [door staff guide](door-staff.md).

## What the buyer gets

1. They choose tickets on the event's page and pay with SumUp.
2. Back on the site, their **order page** shows one QR code per ticket. Each person needs their own code at the door. A screenshot works.
3. A **confirmation email** follows with the same QR codes and a link back to the order page. It usually arrives within minutes, but can take longer on a busy day.

**"I never got my email":** send them to **www.c58.uk/orders** (also linked under the ticket picker and in the footer). They enter the address they bought with and the tickets are sent again. This works for events today or later, and once every 30 minutes per order. It gives the same reply whatever address is typed, so it never shows whether someone has bought.

Online sales close at **midnight (UK time) at the start of the event day**. After that, it's tickets on the door.

## Signing in

Go to **www.c58.uk/admin** and enter the **admin code**. It's different from the door staff code, which doesn't open this area.

- You stay signed in for **2 hours**.
- **Keep the code private:** anyone with it can refund orders. Don't share it in a group chat.
- Too many wrong codes locks that connection out for up to 10 minutes.
- If the code may have got out, tell the developer. Changing it signs everyone out.

## Finding an order

Search by the **exact email address** the order was bought with (capitals don't matter) or by a **ticket code** (it starts `C58-`). There's no list of all orders.

Results show orders that took money, upcoming events first. Abandoned checkouts and failed payments don't appear. Open an order to see its tickets, which have been scanned and when, and what can be done with it.

| Status | Means |
|---|---|
| **Paid** | Tickets are valid |
| **Refund in progress** | A refund has started and hasn't finished. Its tickets won't get in |
| **Refunded** | The money has gone back and the tickets are cancelled |

## Refunding an order

Refunds follow C58's refund policy: owed if C58 cancels the event, on request if it's postponed or materially different, otherwise at your discretion.

- **Always refund here, never in the SumUp app or dashboard.** SumUp doesn't tell the site about a refund made there, so the tickets would still get in at the door.
- **Whole orders only.** Part of an order can't be refunded.
- **Not once a ticket has been scanned.** The page won't offer it. A manager deals with it outside the site, remembering that the order's unused tickets still work.

Press **Refund £X** and read the confirmation before pressing it again. When it's done:

- The money goes back to the card that paid. It usually arrives within a few working days. **SumUp keeps its fee** on the original payment.
- Every ticket on the order is cancelled. The door shows **Cancelled**.
- The places go back on sale, if the event hasn't happened.
- **The buyer is emailed** automatically. The order page shows when.

It can't be undone.

### If it doesn't go through

| Message | What to do |
|---|---|
| **"SumUp didn't confirm the refund. The order is on hold…"** | Nothing to do. The tickets are already refused, and the site checks with SumUp before trying again, so the money can't go back twice. It retries every hour, or press **Try again** after a couple of minutes |
| **"SumUp refused the refund."** | Nothing changed and the tickets still work. Tell the developer |
| **"SumUp's payment doesn't match this order…"** | Nothing was sent. Tell the developer |
| **"A refund for this order is already under way."** | Someone else may have pressed it. Reload in a couple of minutes |

### A cancelled event

The site refunds one order at a time for now. Ask the developer for the event's list of orders, then refund each one here.

## What looks after itself

- **Emails that fail** (confirmations, resends, refund emails) are retried every hour.
- **Refunds on hold** are finished every hour once SumUp answers.
- **The developer is alerted** if anything is still failing, so you don't need to watch for it.

Buyers' replies to any of these emails go to the business inbox.
