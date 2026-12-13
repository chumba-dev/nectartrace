import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ordersApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import MonoText from '../components/ui/MonoText';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';

const statusVariant = {
  PENDING: 'pending',
  CONFIRMED: 'verified',
  DELIVERED: 'verified',
  COMPLETED: 'verified',
  CANCELLED: 'sold',
};

export default function Orders() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isBuyer = user.role === 'BUYER';
  const isAdmin = user.role === 'ADMIN';
  const canManageOrders =
    user.role === 'COOPERATIVE_STAFF' &&
    user.isActive !== false &&
    user.cooperativeMembership?.isActive === true;
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    document.title = 'Orders — NectarTrace';
  }, []);

  const {
    data: orders,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['orders'],
    queryFn: () => ordersApi.list().then((res) => res.data.data),
  });

  const statusMutation = useMutation({
    mutationFn: ({ orderId, status }) =>
      ordersApi.updateStatus(orderId, status),
    onSuccess: (_response, variables) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      queryClient.invalidateQueries({ queryKey: ['harvest-offers'] });
      toast.success(
        variables.status === 'DELIVERED'
          ? 'Order delivered and settlement totals updated'
          : `Order marked ${variables.status.toLowerCase()}`
      );
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || 'Unable to update the order');
    },
  });

  const receiptMutation = useMutation({
    mutationFn: (orderId) => ordersApi.confirmReceipt(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast.success('Receipt confirmed. Order completed.');
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || 'Unable to confirm receipt');
    },
  });

  const cancellationMutation = useMutation({
    mutationFn: ({ orderId, reason }) =>
      isBuyer
        ? ordersApi.cancel(orderId, reason ? { reason } : {})
        : ordersApi.updateStatus(orderId, 'CANCELLED', { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      setCancelTarget(null);
      setCancelReason('');
      toast.success('Order cancelled');
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || 'Unable to cancel the order');
    },
  });

  const updateStatus = (order, status) => {
    statusMutation.mutate({ orderId: order.id, status });
  };

  const openCancelDialog = (order) => {
    setCancelReason('');
    setCancelTarget(order);
  };

  const submitCancellation = (event) => {
    event.preventDefault();
    const reason = cancelReason.trim();
    if (canManageOrders && !reason) {
      toast.error('A cancellation reason is required');
      return;
    }
    cancellationMutation.mutate({
      orderId: cancelTarget.id,
      reason,
    });
  };

  return (
    <>
      <div className="container-content py-20">
        <div className="mb-12">
          <p className="font-mono text-dust text-sm tracking-widest uppercase mb-4">
            Orders
          </p>
          <h1 className="text-display-lg font-display text-ivory mb-4">
            {isBuyer
              ? 'Your purchases'
              : isAdmin
                ? 'Platform order record'
                : 'Cooperative orders'}
          </h1>
          <p className="text-dust">
            {isBuyer
              ? 'Track your purchases and their delivery status.'
              : isAdmin
                ? 'Read-only order access. Use Admin oversight for filters and cooperative grouping.'
                : canManageOrders
                  ? 'Review and manage orders placed against your cooperative listings.'
                  : 'Review orders placed against your cooperative listings.'}
          </p>
        </div>

        {isLoading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="p-6 space-y-3">
                <Skeleton variant="title" className="w-1/3" />
                <Skeleton className="w-full" />
              </Card>
            ))}
          </div>
        )}

        {error && (
          <Card className="border-red-500/30 bg-red-500/5 p-6">
            <p className="text-sm text-red-300">
              Failed to load orders: {error.message}
            </p>
          </Card>
        )}

        {orders && orders.length === 0 && (
          <Card className="p-6">
            <EmptyState
              title="No orders yet"
              description={
                isBuyer
                  ? 'Browse the marketplace to find verified Baringo honey.'
                  : 'New buyer orders will appear here.'
              }
              action={
                isBuyer ? (
                  <Button to="/marketplace">Browse marketplace</Button>
                ) : null
              }
            />
          </Card>
        )}

        {orders && orders.length > 0 && (
          <div className="space-y-4">
            {orders.map((order) => (
              <Card key={order.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <MonoText className="text-beeswax">
                        {order.listing.batch.batchId}
                      </MonoText>
                      <Badge variant={statusVariant[order.status]}>
                        {order.status}
                      </Badge>
                    </div>
                    <h3 className="font-display text-lg text-ivory mb-1">
                      {order.listing.cooperative.name}
                    </h3>
                    <p className="text-dust text-sm">
                      {order.quantityKg}kg · Placed{' '}
                      {new Date(order.createdAt).toLocaleDateString('en-KE', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                    <p className="mt-1 text-sm text-dust">
                      Fulfilment:{' '}
                      {order.fulfilment === 'DELIVERY' ? 'Delivery' : 'Pickup'}
                    </p>
                    {!isBuyer && order.buyer && (
                      <p className="mt-2 text-sm text-dust">
                        Buyer:{' '}
                        <span className="text-ivory">{order.buyer.name}</span>
                        {order.buyer.phone ? ` · ${order.buyer.phone}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-display text-2xl text-ivory">
                      KES {order.totalPrice.toLocaleString()}
                    </p>
                    {canManageOrders &&
                      ['PENDING', 'CONFIRMED'].includes(order.status) && (
                        <div className="mt-4 flex flex-wrap gap-2 sm:justify-end">
                          {order.status === 'PENDING' && (
                            <Button
                              size="sm"
                              onClick={() => updateStatus(order, 'CONFIRMED')}
                              disabled={statusMutation.isPending}
                            >
                              Confirm
                            </Button>
                          )}
                          {order.status === 'CONFIRMED' && (
                            <Button
                              size="sm"
                              onClick={() => updateStatus(order, 'DELIVERED')}
                              disabled={statusMutation.isPending}
                            >
                              Mark delivered
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openCancelDialog(order)}
                            disabled={cancellationMutation.isPending}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    {isBuyer && order.status === 'PENDING' && (
                      <div className="mt-4 sm:flex sm:justify-end">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openCancelDialog(order)}
                          disabled={cancellationMutation.isPending}
                        >
                          Cancel order
                        </Button>
                      </div>
                    )}
                    {isBuyer && order.status === 'DELIVERED' && (
                      <div className="mt-4 sm:flex sm:justify-end">
                        <Button
                          size="sm"
                          onClick={() => receiptMutation.mutate(order.id)}
                          disabled={receiptMutation.isPending}
                        >
                          {receiptMutation.isPending &&
                          receiptMutation.variables === order.id
                            ? 'Confirming…'
                            : 'Confirm receipt'}
                        </Button>
                      </div>
                    )}
                    {isBuyer &&
                      order.status === 'COMPLETED' &&
                      order.completedAt && (
                        <p className="mt-3 text-xs text-dust">
                          Receipt confirmed{' '}
                          {new Date(order.completedAt).toLocaleDateString(
                            'en-KE',
                            { month: 'short', day: 'numeric', year: 'numeric' }
                          )}
                        </p>
                      )}
                  </div>
                </div>
                {order.status === 'CANCELLED' && order.cancelReason && (
                  <p className="mt-4 border-t border-dust/10 pt-3 text-sm text-dust">
                    Cancellation reason: {order.cancelReason}
                  </p>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => !cancellationMutation.isPending && setCancelTarget(null)}
        title="Cancel order"
      >
        <form onSubmit={submitCancellation}>
          <p className="mb-4 text-sm leading-6 text-dust">
            This will cancel order #{cancelTarget?.id} and return its reserved
            quantity to the listing.
            {canManageOrders ? ' Please provide a reason for the buyer.' : ''}
          </p>
          <label
            htmlFor="order-cancellation-reason"
            className="mb-2 block text-sm text-dust"
          >
            Reason {canManageOrders ? '(required)' : '(optional)'}
          </label>
          <textarea
            id="order-cancellation-reason"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            maxLength={500}
            rows={3}
            className="w-full rounded-md border border-dust/20 bg-obsidian px-4 py-3 text-sm text-ivory focus:border-beeswax focus:outline-none"
          />
          <div className="mt-5 flex justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCancelTarget(null)}
              disabled={cancellationMutation.isPending}
            >
              Keep order
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={cancellationMutation.isPending}
            >
              {cancellationMutation.isPending
                ? 'Cancelling…'
                : 'Confirm cancellation'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
