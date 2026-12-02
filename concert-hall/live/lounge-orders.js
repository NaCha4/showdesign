export function createLoungeOrders(model, goToPickup, serving) {
  const openButton = document.querySelector('#lounge-menu');
  const dialog = document.querySelector('#lounge-orders');
  const shops = document.querySelector('#lounge-shops');
  const items = document.querySelector('#lounge-items');
  const ticketBox = document.querySelector('#lounge-ticket');
  let shop = model.market[0];
  let ticket = null;
  let nearPickup = false;

  function button(text, onClick, className = 'pill') {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.className = className;
    control.addEventListener('click', onClick);
    return control;
  }

  const shopButtons = model.market.map((station) => button(station.name, () => {
    shop = station;
    render();
    items.querySelector('button')?.focus();
  }));
  shops.replaceChildren(...shopButtons);

  function render() {
    for (const [i, control] of shopButtons.entries()) {
      control.setAttribute('aria-pressed', String(model.market[i] === shop));
    }
    const locked = ticket?.state === 'ordered' || ticket?.state === 'held';
    items.replaceChildren(...shop.menu.map((dish) => {
      const order = button(dish, () => {
        ticket = { dish, shop, state: 'ordered' };
        render();
        ticketBox.querySelector('button').focus();
      });
      order.disabled = locked;
      return order;
    }));
    openButton.textContent = ticket?.state === 'ordered' && nearPickup ? '주문 받기' : '먹거리 메뉴';
    ticketBox.replaceChildren();
    if (!ticket) return;
    const message = document.createElement('p');
    const actionBar = document.createElement('div');
    actionBar.className = 'lounge-order-actions';
    if (ticket.state === 'ordered') {
      message.textContent = `${ticket.dish} · ${ticket.shop.name} 픽업 준비 완료`;
      if (nearPickup) {
        actionBar.append(button('받기', () => {
          ticket.state = 'held';
          serving.hold(ticket.shop.id);
          render();
          dialog.close();
        }, 'pill primary'));
      } else {
        actionBar.append(button('픽업대로 이동', () => {
          dialog.close();
          goToPickup(ticket.shop);
          openButton.focus();
        }, 'pill primary'));
      }
      actionBar.append(button('주문 취소', () => {
        ticket = null;
        render();
        items.querySelector('button').focus();
      }));
    } else if (ticket.state === 'held') {
      message.textContent = `${ticket.dish} 픽업을 마쳤습니다.`;
      actionBar.append(button('맛보기', () => {
        ticket.state = 'enjoyed';
        serving.taste();
        render();
        dialog.close();
      }, 'pill primary'));
    } else {
      message.textContent = `${ticket.dish} 시식을 마쳤습니다.`;
    }
    ticketBox.append(message, actionBar);
  }
  openButton.addEventListener('click', () => {
    render();
    dialog.showModal();
    (ticketBox.querySelector('button') ?? shopButtons[0]).focus();
  });

  return {
    dialog,
    update({ x, y, z }, exploring, immersive) {
      const visible = exploring && !immersive && Math.abs(y - model.lounge.level) < .3;
      openButton.hidden = !visible;
      const spot = ticket?.shop.pickup;
      const atCounter = visible && !!spot && Math.hypot(x - spot.x, z - spot.z) < 1.45;
      if (nearPickup !== atCounter) {
        nearPickup = atCounter;
        if (dialog.open) render();
        else openButton.textContent = ticket?.state === 'ordered' && nearPickup ? '주문 받기' : '먹거리 메뉴';
      }
      if (!visible && dialog.open) dialog.close();
    },
  };
}
