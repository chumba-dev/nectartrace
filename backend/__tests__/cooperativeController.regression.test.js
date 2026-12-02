jest.mock('../src/config/db', () => ({}));

const { listCooperativeAreas } = require('../src/controllers/cooperativeController');

test('cooperative area options expose the same canonical ward and sub-county used by USSD', () => {
  const res = { json: jest.fn() };

  listCooperativeAreas({}, res);

  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    success: true,
    data: expect.arrayContaining([
      { ward: 'Eldama Ravine', subCounty: 'Koibatek' },
    ]),
  }));
});
