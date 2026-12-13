// Lets REST controllers emit socket events without circular imports.
let io = null;
module.exports = {
  setIo: (instance) => {
    io = instance;
  },
  getIo: () => io,
};