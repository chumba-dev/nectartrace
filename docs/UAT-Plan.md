# NectarTrace User Acceptance Testing

## Target Users
- 5 Baringo beekeepers (or role-play)
- 3 urban honey buyers
- 1 platform administrator

## Test Scenarios

### For Farmers (USSD)
1. Dial *483# on a feature phone
2. Log harvest of 15kg
3. Check market price
4. View account summary
5. List honey for sale

### For Cooperative Staff (Web)
1. Register/login as cooperative staff
2. Register a new batch
3. View QR code
4. Create a marketplace listing with a title, price, and cover image
5. View stats dashboard

### For Buyers (Web)
1. Browse marketplace
2. Filter by location and moisture, then verify stock filtering and newest, price, and rating sorts
3. View a listing and verify its title, batch facts, and traceability details
4. Place an order using Pickup, then verify the fulfilment choice appears in order tracking
5. Place an order using Delivery and verify the choice persists after sign-in
6. Cancel a pending order and verify the reserved quantity is restored
7. Track another order as the cooperative confirms and delivers it
8. Confirm receipt as the buyer and verify the order is Completed
9. Verify a buyer cannot cancel after the cooperative confirms the order
10. Submit a review, edit it within 7 days, and verify it appears publicly
11. Report a suspicious review or a private problem with an order
12. Scan a batch QR code and verify matching database/on-chain details, cooperative access, transaction proof, and scan activity
13. Verify unknown batch IDs, changed database fields, and removed cooperative access show distinct failure states
14. Report a suspicious jar and confirm the report is accepted without collecting scan IP addresses
15. Sort and paginate listing reviews; verify the count and average remain correct

### For Cooperative Staff (Order Lifecycle)
1. Confirm a pending order and verify `confirmedAt` is returned
2. Deliver a confirmed order, verify `deliveredAt`, and check the buyer receives an SMS
3. Cancel a pending or confirmed order with a reason and verify stock is restored
4. Verify an order cannot be cancelled without a reason

### For Cooperative Staff (Reviews and Issues)
1. Reply to a published review for the cooperative
2. View and update an issue reported against one of the cooperative's orders

### For Administrators (Review Moderation)
1. View flagged marketplace reviews and their reports
2. Browse review reports and order issues
3. Restore a review or hide it from public listings

## Success Criteria
- Farmer completes USSD flow without help: 4/5
- Buyer trusts blockchain verification: 3/3
- A buyer can only review an order after confirming receipt
- Only pending orders can be cancelled by buyers
- Cooperative cancellations require a reason
- Delivered orders notify the buyer by SMS
- Published review averages appear after at least 3 reviews
- Only administrators can hide reviews
- SUS score ≥ 70

The optional seven-day auto-completion job is disabled by default. In a test
environment, enable it with `ORDER_AUTO_COMPLETE_ENABLED=true` and verify that
only orders delivered at least seven days earlier are completed and logged.